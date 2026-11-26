export function Footer() {
  return (
    <footer>
      <a href={LINKS.privacy}>Privacy Policy</a>
      <a href={LINKS.terms}>Terms of Service</a>
    </footer>
  );
}
const LINKS = { privacy: "https://example.com/legal/privacy", terms: "https://example.com/legal/terms" };
