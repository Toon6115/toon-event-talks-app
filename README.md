# BigQuery Release Notes Tracker

A sleek, modern, and highly interactive web application designed to track, filter, and share Google Cloud BigQuery release notes. The app parses Google's official Atom XML feed, caches it locally for speed, and provides a beautiful dashboard where users can filter updates and directly format them into summaries to share on X (formerly Twitter).

---

## 🚀 Key Features

- **Real-Time Data Parsing**: Fetches the official Google Cloud BigQuery release notes feed directly.
- **Smart Caching System**: Integrates an in-memory caching mechanism (1-minute TTL) to ensure extremely fast page loads and avoid rate limits.
- **Interactive Dashboard Statistics**: Provides visual quick-stats (Total Updates, Features, Changes, Deprecations & Fixes).
- **Search & Category Filtering**: Filter notes by search keywords or categorize updates dynamically (Features, Changes, Others) without reloading the page.
- **Batch Selection & Sharing**: Select one or multiple release notes to compose and format a summarized draft.
- **X/Twitter Draft Composer**: Includes a live-preview modal that mirrors a real X/Twitter post, checks character limits, and offers one-click copy-to-clipboard or direct posting on X.
- **Export to CSV**: Download a formatted spreadsheet (.csv) of the currently filtered/searched release notes instantly.
- **Individual Card Copy**: Direct button on each card to copy the update details (pre-formatted with service name, type, and date) in one click.

---

## 🛠️ Technology Stack

- **Backend**: Python 3.13+, Flask
- **Frontend**: Vanilla HTML5 (Semantic Structure), CSS3 (Modern variables, Glassmorphism, animations, responsive design), Vanilla JavaScript (ES6+)
- **Data Source**: Google Cloud BigQuery Release Notes RSS/Atom Feed (`xml.etree.ElementTree`)

---

## 📁 Project Structure

```text
toon-event-talks-app/
├── app.py               # Main Flask application & caching layer
├── templates/
│   └── index.html       # Single-page dashboard interface template
├── static/
│   ├── css/
│   │   └── style.css    # Premium CSS design system, layouts, and modals
│   └── js/
│       └── app.js       # Dynamic feed loading, searching, stats, and sharing logic
├── .gitignore           # File exclusion configurations (venv, cache, IDE files)
└── README.md            # Project documentation (this file)
```

---

## 💻 Setup and Installation

### 1. Prerequisites
Ensure you have Python 3 installed. You can check your version by running:
```bash
python3 --version
```

### 2. Clone the Repository
```bash
git clone https://github.com/Toon6115/toon-event-talks-app.git
cd toon-event-talks-app
```

### 3. Create a Virtual Environment (Optional but Recommended)
```bash
python3 -m venv venv
source venv/bin/activate  # On macOS/Linux
# venv\Scripts\activate  # On Windows
```

### 4. Install Dependencies
Flask is the only external dependency. Install it using pip:
```bash
pip install Flask
```

---

## ⚙️ How to Run

Start the Flask development server:
```bash
python3 app.py
```

By default, the server runs on port **5001** to avoid conflicts with macOS AirPlay (which uses port 5000):
```text
 * Running on http://127.0.0.1:5001
Press CTRL+C to quit
```

Open [http://127.0.0.1:5001](http://127.0.0.1:5001) in your browser to explore the dashboard.

---

## 🛡️ License

This project is open-source and available under the [MIT License](LICENSE).
