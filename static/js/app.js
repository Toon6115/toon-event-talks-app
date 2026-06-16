// Global Application State
let state = {
    rawEntries: [],     // Raw entries from API
    allUpdates: [],     // Parsed individual updates
    filteredUpdates: [],// Updates after applying search/filters
    selectedUpdates: new Set(), // Set of selected update IDs
    currentCategory: 'all',     // Current category filter
    searchQuery: '',            // Current search query
    isFetching: false
};

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const refreshBtnText = refreshBtn.querySelector('.btn-text');
const refreshIcon = refreshBtn.querySelector('.spinner-icon');
const exportCsvBtn = document.getElementById('export-csv-btn');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search-btn');
const filterPills = document.querySelectorAll('.filter-pill');
const feedLoader = document.getElementById('feed-loader');
const emptyState = document.getElementById('empty-state');
const releaseFeed = document.getElementById('release-feed');
const statusBanner = document.getElementById('status-banner');
const floatingBar = document.getElementById('floating-bar');
const selectedCountBadge = document.getElementById('selected-count-badge');
const tweetBatchBtn = document.getElementById('tweet-batch-btn');
const clearSelectionBtn = document.getElementById('clear-selection-btn');

// Stats Elements
const statTotal = document.getElementById('stat-total');
const statFeatures = document.getElementById('stat-features');
const statChanges = document.getElementById('stat-changes');
const statFixes = document.getElementById('stat-fixes');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const modalCloseBtn = document.getElementById('modal-close-btn');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const charWarning = document.getElementById('char-warning');
const tweetPreviewText = document.getElementById('tweet-preview-text');
const copyTweetBtn = document.getElementById('copy-tweet-btn');
const publishTweetBtn = document.getElementById('publish-tweet-btn');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleases(false);
    setupEventListeners();
});

// Setup Events
function setupEventListeners() {
    // Refresh feed
    refreshBtn.addEventListener('click', () => fetchReleases(true));
    
    // Export to CSV
    exportCsvBtn.addEventListener('click', exportToCSV);
    
    // Search input
    searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value.toLowerCase().trim();
        clearSearchBtn.style.display = state.searchQuery ? 'block' : 'none';
        applyFiltersAndSearch();
    });
    
    // Clear search
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        state.searchQuery = '';
        clearSearchBtn.style.display = 'none';
        applyFiltersAndSearch();
    });
    
    // Category pills
    filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            filterPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            state.currentCategory = pill.dataset.category;
            applyFiltersAndSearch();
        });
    });
    
    // Clear selection
    clearSelectionBtn.addEventListener('click', clearAllSelection);
    
    // Tweet batch
    tweetBatchBtn.addEventListener('click', openBatchTweetModal);
    
    // Modal close
    modalCloseBtn.addEventListener('click', closeTweetModal);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) closeTweetModal();
    });
    
    // Tweet textarea live updates
    tweetTextarea.addEventListener('input', updateTweetComposerStats);
    
    // Copy tweet text
    copyTweetBtn.addEventListener('click', copyTweetToClipboard);
    
    // Publish to X/Twitter
    publishTweetBtn.addEventListener('click', publishTweetToX);
}

// Fetch Releases from Flask API
async function fetchReleases(forceRefresh = false) {
    if (state.isFetching) return;
    
    state.isFetching = true;
    showLoading(true);
    refreshIcon.classList.add('loading');
    refreshBtn.disabled = true;
    if (forceRefresh) refreshBtnText.textContent = "Refreshing...";
    
    try {
        const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        const result = await response.json();
        
        if (result.status === 'success' || result.status === 'warning') {
            state.rawEntries = result.data;
            processReleaseNotes(result.data);
            
            // Show status banner if warned (network fallback) or loaded
            if (result.status === 'warning') {
                showBanner(result.message, 'warning');
            } else if (forceRefresh) {
                showBanner('Release notes refreshed successfully!', 'success');
            } else {
                hideBanner();
            }
        } else {
            showBanner(result.message || 'Failed to fetch release notes.', 'error');
            showEmptyState(true);
        }
    } catch (error) {
        console.error('Fetch error:', error);
        showBanner('Network error: Could not reach Flask server. Check console.', 'error');
        showEmptyState(true);
    } finally {
        state.isFetching = false;
        showLoading(false);
        refreshIcon.classList.remove('loading');
        refreshBtn.disabled = false;
        refreshBtnText.textContent = "Refresh Feed";
    }
}

// Process entries and split them into individual updates
function processReleaseNotes(entries) {
    const parser = new DOMParser();
    const parsedUpdates = [];
    
    entries.forEach((entry, entryIndex) => {
        // Parse the HTML content using browser's native DOMParser
        const doc = parser.parseFromString(entry.content, 'text/html');
        let currentUpdate = null;
        let updateCount = 0;
        
        // Loop through direct children of the parsed body
        Array.from(doc.body.children).forEach((child) => {
            if (child.tagName === 'H3') {
                // Save previous update if it exists
                if (currentUpdate) {
                    parsedUpdates.push(currentUpdate);
                    updateCount++;
                }
                
                const typeText = child.textContent.trim();
                currentUpdate = {
                    id: `entry-${entryIndex}-up-${updateCount}`,
                    date: entry.title,
                    link: entry.link,
                    type: typeText, // e.g. "Feature", "Changed", "Deprecated"
                    html: '',
                    text: '',
                    timestamp: entry.updated
                };
            } else {
                // Fallback for content that doesn't start with H3 (rare but safe)
                if (!currentUpdate) {
                    currentUpdate = {
                        id: `entry-${entryIndex}-up-${updateCount}`,
                        date: entry.title,
                        link: entry.link,
                        type: 'Info',
                        html: '',
                        text: '',
                        timestamp: entry.updated
                    };
                }
                currentUpdate.html += child.outerHTML;
                currentUpdate.text += child.textContent + '\n';
            }
        });
        
        if (currentUpdate) {
            parsedUpdates.push(currentUpdate);
        }
    });
    
    state.allUpdates = parsedUpdates;
    calculateStats();
    applyFiltersAndSearch();
}

// Calculate feed statistics
function calculateStats() {
    const total = state.allUpdates.length;
    let features = 0;
    let changes = 0;
    let fixes = 0;
    
    state.allUpdates.forEach(up => {
        const typeLower = up.type.toLowerCase();
        if (typeLower.includes('feature')) {
            features++;
        } else if (typeLower.includes('changed') || typeLower.includes('change')) {
            changes++;
        } else {
            fixes++; // Includes Deprecated, Fixed, Broken, Info, etc.
        }
    });
    
    statTotal.textContent = total;
    statFeatures.textContent = features;
    statChanges.textContent = changes;
    statFixes.textContent = fixes;
}

// Apply Category Filter & Text Search
function applyFiltersAndSearch() {
    state.filteredUpdates = state.allUpdates.filter(update => {
        // 1. Category Filter
        const typeLower = update.type.toLowerCase();
        let matchesCategory = true;
        
        if (state.currentCategory === 'feature') {
            matchesCategory = typeLower.includes('feature');
        } else if (state.currentCategory === 'changed') {
            matchesCategory = typeLower.includes('changed') || typeLower.includes('change');
        } else if (state.currentCategory === 'deprecated-broken-fixed') {
            matchesCategory = !typeLower.includes('feature') && !typeLower.includes('changed') && !typeLower.includes('change');
        }
        
        if (!matchesCategory) return false;
        
        // 2. Search query filter
        if (state.searchQuery) {
            const dateMatch = update.date.toLowerCase().includes(state.searchQuery);
            const typeMatch = update.type.toLowerCase().includes(state.searchQuery);
            const contentMatch = update.text.toLowerCase().includes(state.searchQuery);
            return dateMatch || typeMatch || contentMatch;
        }
        
        return true;
    });
    
    renderFeed();
}

// Render the feed grouped by Date
function renderFeed() {
    if (state.filteredUpdates.length === 0) {
        releaseFeed.style.display = 'none';
        showEmptyState(true);
        return;
    }
    
    showEmptyState(false);
    releaseFeed.style.display = 'block';
    releaseFeed.innerHTML = '';
    
    // Group updates by date
    const grouped = {};
    state.filteredUpdates.forEach(up => {
        if (!grouped[up.date]) {
            grouped[up.date] = [];
        }
        grouped[up.date].push(up);
    });
    
    // Render grouped dates
    for (const date in grouped) {
        const dateSection = document.createElement('div');
        dateSection.className = 'date-section';
        
        const dateHeader = document.createElement('div');
        dateHeader.className = 'date-header';
        dateHeader.textContent = date;
        dateSection.appendChild(dateHeader);
        
        const listContainer = document.createElement('div');
        listContainer.className = 'updates-list';
        
        grouped[date].forEach(up => {
            const card = createUpdateCard(up);
            listContainer.appendChild(card);
        });
        
        dateSection.appendChild(listContainer);
        releaseFeed.appendChild(dateSection);
    }
}

// Create Card DOM element
function createUpdateCard(up) {
    const card = document.createElement('div');
    const isSelected = state.selectedUpdates.has(up.id);
    card.className = `update-card ${isSelected ? 'selected' : ''}`;
    card.dataset.id = up.id;
    
    // Determine badge type class
    const typeLower = up.type.toLowerCase();
    let badgeClass = 'badge-fixes';
    if (typeLower.includes('feature')) {
        badgeClass = 'badge-feature';
    } else if (typeLower.includes('changed') || typeLower.includes('change')) {
        badgeClass = 'badge-changed';
    }
    
    card.innerHTML = `
        <div class="card-selector">
            <div class="custom-checkbox" aria-label="Select update for tweeting">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
            </div>
        </div>
        <div class="card-content-wrapper">
            <div class="card-meta">
                <span class="badge ${badgeClass}">${up.type}</span>
                ${up.link ? `<a href="${up.link}" target="_blank" class="card-source-link" rel="noopener noreferrer">
                    Official Docs
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                        <polyline points="15 3 21 3 21 9"></polyline>
                        <line x1="10" y1="14" x2="21" y2="3"></line>
                    </svg>
                </a>` : ''}
            </div>
            <div class="card-body">
                ${up.html}
            </div>
            <div class="card-actions">
                <button class="card-btn card-btn-copy" title="Copy update description to clipboard">
                    <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                    </svg>
                    <span>Copy</span>
                </button>
                <button class="card-btn card-btn-tweet" title="Tweet this specific update">
                    <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                    </svg>
                    <span>Tweet</span>
                </button>
            </div>
        </div>
    `;
    
    // Add Click listener for card (select toggle)
    card.addEventListener('click', (e) => {
        // Prevent click events from buttons or links from triggering card selection
        if (e.target.closest('a') || e.target.closest('.card-btn')) return;
        
        toggleCardSelection(up.id, card);
    });
    
    // Copy button listener
    const copyBtn = card.querySelector('.card-btn-copy');
    copyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const formattedCopyText = `BigQuery ${up.type} (${up.date}):\n${up.text.trim()}`;
        copyTextToClipboard(formattedCopyText, copyBtn);
    });
    
    // Single Tweet button listener
    const tweetBtn = card.querySelector('.card-btn-tweet');
    tweetBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openSingleTweetModal(up);
    });
    
    return card;
}

// Toggle card selection
function toggleCardSelection(id, cardEl) {
    if (state.selectedUpdates.has(id)) {
        state.selectedUpdates.delete(id);
        cardEl.classList.remove('selected');
    } else {
        state.selectedUpdates.add(id);
        cardEl.classList.add('selected');
    }
    
    updateFloatingBar();
}

// Update floating bar status
function updateFloatingBar() {
    const count = state.selectedUpdates.size;
    selectedCountBadge.textContent = count;
    
    if (count > 0) {
        floatingBar.classList.add('active');
    } else {
        floatingBar.classList.remove('active');
    }
}

// Clear all selected updates
function clearAllSelection() {
    state.selectedUpdates.clear();
    updateFloatingBar();
    
    // Re-render feed to reflect visual changes
    const cards = document.querySelectorAll('.update-card');
    cards.forEach(card => card.classList.remove('selected'));
}

// Copy Plain Text helper
async function copyTextToClipboard(text, btnEl) {
    try {
        await navigator.clipboard.writeText(text);
        const label = btnEl.querySelector('span');
        const originalText = label.textContent;
        label.textContent = "Copied!";
        btnEl.style.color = "var(--accent-green)";
        
        setTimeout(() => {
            label.textContent = originalText;
            btnEl.style.color = "";
        }, 2000);
    } catch (err) {
        console.error('Failed to copy text: ', err);
    }
}

// Generate single update tweet text
function generateTweetText(up) {
    const emojiMap = {
        'feature': '🚀',
        'changed': '🔄',
        'deprecated': '⚠️',
        'fixed': '🛠️',
        'broken': '🚨',
        'info': 'ℹ️'
    };
    
    const typeLower = up.type.toLowerCase();
    let emoji = '📢';
    for (const key in emojiMap) {
        if (typeLower.includes(key)) {
            emoji = emojiMap[key];
            break;
        }
    }
    
    // Clean text by replacing newlines and multiple spaces with a single space
    let cleanText = up.text
        .replace(/\s+/g, ' ')
        .trim();
    
    // Truncate summary if too long for standard tweet
    const maxBodyLen = 140;
    if (cleanText.length > maxBodyLen) {
        cleanText = cleanText.substring(0, maxBodyLen).trim() + '...';
    }
    
    let tweet = `${emoji} BigQuery ${up.type} (${up.date}):\n${cleanText}\n\n`;
    if (up.link) {
        // Use clean release link
        tweet += `Read more: ${up.link}\n`;
    }
    tweet += `#BigQuery #GCP #DataEngineering`;
    return tweet;
}

// Generate batch/multiple updates summary tweet text
function generateBatchTweetText(updates) {
    let tweet = `📅 BigQuery Updates Summary:\n`;
    const maxItems = 3;
    
    const emojiMap = {
        'feature': '🚀',
        'changed': '🔄',
        'deprecated': '⚠️',
        'fixed': '🛠️',
        'broken': '🚨',
        'info': 'ℹ️'
    };
    
    updates.slice(0, maxItems).forEach((up) => {
        const typeLower = up.type.toLowerCase();
        let emoji = '•';
        for (const key in emojiMap) {
            if (typeLower.includes(key)) {
                emoji = emojiMap[key];
                break;
            }
        }
        
        let desc = up.text.replace(/\s+/g, ' ').trim();
        if (desc.length > 55) {
            desc = desc.substring(0, 52) + '...';
        }
        tweet += `${emoji} [${up.type}] ${desc}\n`;
    });
    
    if (updates.length > maxItems) {
        tweet += `• And ${updates.length - maxItems} more updates...\n`;
    }
    
    tweet += `\nCheck out the full notes:\nhttps://docs.cloud.google.com/bigquery/docs/release-notes\n#BigQuery #GCP`;
    return tweet;
}

// Open tweet modal for a single update
function openSingleTweetModal(up) {
    const text = generateTweetText(up);
    tweetTextarea.value = text;
    openTweetModal();
}

// Open tweet modal for multiple selected updates
function openBatchTweetModal() {
    const selectedList = state.allUpdates.filter(up => state.selectedUpdates.has(up.id));
    if (selectedList.length === 0) return;
    
    const text = generateBatchTweetText(selectedList);
    tweetTextarea.value = text;
    openTweetModal();
}

// Open Tweet Modal
function openTweetModal() {
    tweetModal.classList.add('active');
    updateTweetComposerStats();
    tweetTextarea.focus();
}

// Close Tweet Modal
function closeTweetModal() {
    tweetModal.classList.remove('active');
}

// Live character limits count & mockup updates
function updateTweetComposerStats() {
    const text = tweetTextarea.value;
    const len = text.length;
    charCounter.textContent = `${len} / 280`;
    
    // Highlight character count based on limits
    if (len > 280) {
        charCounter.className = 'char-counter exceeded';
        charWarning.style.display = 'block';
    } else if (len > 250) {
        charCounter.className = 'char-counter warning';
        charWarning.style.display = 'none';
    } else {
        charCounter.className = 'char-counter';
        charWarning.style.display = 'none';
    }
    
    // Format preview text to render URLs clickable (mock)
    let formattedText = escapeHtml(text);
    // Basic URL regex wrapper
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    formattedText = formattedText.replace(urlRegex, '<a href="$1" target="_blank">$1</a>');
    // Basic Hashtag wrapper
    const hashtagRegex = /(#[a-zA-Z0-9_]+)/g;
    formattedText = formattedText.replace(hashtagRegex, '<a href="https://twitter.com/search?q=$1" target="_blank">$1</a>');
    
    tweetPreviewText.innerHTML = formattedText;
}

// Copy Composer Text to Clipboard
async function copyTweetToClipboard() {
    const text = tweetTextarea.value;
    try {
        await navigator.clipboard.writeText(text);
        const originalText = copyTweetBtn.innerHTML;
        copyTweetBtn.innerHTML = `
            <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="var(--accent-green)" stroke-width="2">
                <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
            Copied!
        `;
        copyTweetBtn.style.color = "var(--accent-green)";
        copyTweetBtn.disabled = true;
        
        setTimeout(() => {
            copyTweetBtn.innerHTML = originalText;
            copyTweetBtn.style.color = "";
            copyTweetBtn.disabled = false;
        }, 2000);
    } catch (err) {
        console.error('Failed to copy tweet text: ', err);
    }
}

// Share text by opening X / Twitter share intent URL
function publishTweetToX() {
    const text = tweetTextarea.value;
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
}

// Helper: Show/Hide loaders
function showLoading(show) {
    feedLoader.style.display = show ? 'flex' : 'none';
}

// Helper: Show/Hide empty state
function showEmptyState(show) {
    emptyState.style.display = show ? 'flex' : 'none';
}

// Helper: Status banner management
function showBanner(message, type) {
    statusBanner.style.display = 'flex';
    statusBanner.className = `status-banner ${type}`;
    
    let iconSvg = '';
    if (type === 'success') {
        iconSvg = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
    } else if (type === 'warning') {
        iconSvg = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`;
    } else if (type === 'error') {
        iconSvg = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`;
    }
    
    statusBanner.innerHTML = `${iconSvg} <span>${message}</span>`;
    
    // Auto hide success banners after 4 seconds
    if (type === 'success') {
        setTimeout(hideBanner, 4000);
    }
}

function hideBanner() {
    statusBanner.style.display = 'none';
}

// Helper: Escape HTML string
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Export Filtered Release Notes to CSV
function exportToCSV() {
    if (state.filteredUpdates.length === 0) {
        showBanner('No release notes to export.', 'warning');
        return;
    }
    
    // Define CSV Headers
    const headers = ['Date', 'Type', 'Description', 'Link'];
    
    // Format rows
    const rows = state.filteredUpdates.map(up => {
        const cleanText = up.text.replace(/\s+/g, ' ').trim();
        return [
            up.date,
            up.type,
            cleanText,
            up.link || ''
        ];
    });
    
    // Combine headers and rows
    const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(val => {
            const escaped = ('' + val).replace(/"/g, '""');
            return `"${escaped}"`;
        }).join(','))
    ].join('\n');
    
    // Create download trigger
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    
    // Construct dynamic descriptive filename based on filters/search
    let filename = 'bigquery_release_notes';
    if (state.currentCategory !== 'all') {
        filename += `_${state.currentCategory}`;
    }
    if (state.searchQuery) {
        // Sanitize search query for safe filename
        const cleanQuery = state.searchQuery.replace(/[^a-z0-9]/gi, '_').substring(0, 30);
        filename += `_search_${cleanQuery}`;
    }
    filename += '.csv';
    
    link.setAttribute("download", filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showBanner('Exported to CSV successfully!', 'success');
}
