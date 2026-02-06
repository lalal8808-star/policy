from googlesearch import search

print("--- Basic Search ---")
for res in search("청년의 기준", num_results=3, lang="ko"):
    print(res)

print("\n--- Advanced Search (Attempt) ---")
try:
    for res in search("청년의 기준", num_results=3, lang="ko", advanced=True):
        print(f"Title: {res.title}")
        print(f"Desc: {res.description}")
        print(f"URL: {res.url}")
        print("-" * 20)
except Exception as e:
    print(f"Advanced search failed: {e}")
