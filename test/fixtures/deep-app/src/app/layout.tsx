export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script src="https://www.googletagmanager.com/gtm.js?id=GTM-ABC1234" />
        <script dangerouslySetInnerHTML={{ __html: "fbq('init', '123'); fbq('track', 'PageView');" }} />
        <script src="https://connect.facebook.net/en_US/fbevents.js" />
      </head>
      <body>{children}<footer><a href="/privacy">Privacy</a> <a href="/terms">Terms</a></footer></body>
    </html>
  );
}
