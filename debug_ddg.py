from duckduckgo_search import DDGS

print("--- DuckDuckGo Search Test ---")
try:
    with DDGS() as ddgs:
        print("Querying: 대한민국 2024년 청년도약계좌 조건은?")
        results = list(ddgs.text("대한민국 2024년 청년도약계좌 조건은?", region='kr-kr', max_results=3))
        if results:
            for r in results:
                print(f"Title: {r['title']}")
                print(f"Body: {r['body']}")
                print(f"URL: {r['href']}")
                print("-" * 20)
        else:
            print("No results found.")
except Exception as e:
    print(f"DDG Search failed: {e}")
