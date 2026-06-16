from flask import Flask, render_template, jsonify, request
import urllib.request
import xml.etree.ElementTree as ET
import time

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION = 60  # Cache for 1 minute

def fetch_and_parse_feed():
    headers = {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'}
    req = urllib.request.Request(FEED_URL, headers=headers)
    with urllib.request.urlopen(req, timeout=10) as response:
        xml_data = response.read()
    
    root = ET.fromstring(xml_data)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = root.findall('atom:entry', ns)
    releases = []
    
    for entry in entries:
        title_el = entry.find('atom:title', ns)
        title = title_el.text if title_el is not None else "Unknown Date"
        
        id_el = entry.find('atom:id', ns)
        id_val = id_el.text if id_el is not None else ""
        
        updated_el = entry.find('atom:updated', ns)
        updated = updated_el.text if updated_el is not None else ""
        
        link_el = entry.find("atom:link[@rel='alternate']", ns)
        if link_el is None:
            link_el = entry.find("atom:link", ns)
        link = link_el.attrib.get('href', '') if link_el is not None else ''
        
        content_el = entry.find('atom:content', ns)
        content = content_el.text if content_el is not None else ""
        
        releases.append({
            'title': title,
            'id': id_val,
            'updated': updated,
            'link': link,
            'content': content
        })
    return releases

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    if force_refresh or not cache["data"] or (now - cache["last_fetched"] > CACHE_DURATION):
        try:
            releases = fetch_and_parse_feed()
            cache["data"] = releases
            cache["last_fetched"] = now
            return jsonify({"status": "success", "data": releases, "cached": False})
        except Exception as e:
            if cache["data"]:
                return jsonify({
                    "status": "warning",
                    "data": cache["data"],
                    "cached": True,
                    "message": f"Failed to refresh feed: {str(e)}. Showing cached data."
                })
            return jsonify({"status": "error", "message": f"Failed to fetch release notes: {str(e)}"}), 500
    else:
        return jsonify({"status": "success", "data": cache["data"], "cached": True})

if __name__ == '__main__':
    # Running on port 5001 to avoid default mac OS AirPlay port conflicts on 5000
    app.run(debug=True, port=5001)
