from duckduckgo_search import DDGS

queries = [
    ("대한민국 2024년 청년도약계좌 조건", "kr-kr"),
    ("대한민국 정책 2024년 청년도약계좌 조건", "kr-kr"),
    ("청년도약계좌 조건", "kr-kr")
]

print("--- Final Prefix Debug ---")
try:
    with DDGS() as ddgs:
        for q, r in queries:
            print(f"\nQuery: {q}")
            results = list(ddgs.text(q, region=r, max_results=3))
            if results:
                for res in results:
                    print(f" - {res['title']} ({res['href']})")
            else:
                print(" - No results")
except Exception as e:
    print(f"Error: {e}")
