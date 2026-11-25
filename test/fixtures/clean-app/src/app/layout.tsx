import CookieConsent from "react-cookie-consent";
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <CookieConsent />
        <footer><a href="/privacy">Privacy</a> <a href="/terms">Terms</a></footer>
      </body>
    </html>
  );
}
