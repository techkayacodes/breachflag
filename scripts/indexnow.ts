// Tells Bing, Yandex and other IndexNow search engines that breachflag.com's
// pages changed, so they recrawl now instead of whenever they next visit.
// Reads the live sitemap, so new pages are picked up automatically.
// Run: npm run indexnow   (also runs from GitHub Actions after a push to main)
const HOST = "breachflag.com";
const KEY = "c972fdedc52d5a39367720da7c4d6110"; // matches public/c972fdedc52d5a39367720da7c4d6110.txt

async function main() {
  const xml = await (await fetch(`https://${HOST}/sitemap.xml`)).text();
  const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (!urlList.length) throw new Error("No URLs found in the sitemap.");

  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
  });
  console.log(`IndexNow: ${res.status} for ${urlList.length} URLs`);
  if (res.status >= 300) throw new Error(await res.text());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
