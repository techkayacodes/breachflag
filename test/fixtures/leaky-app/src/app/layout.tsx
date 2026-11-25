export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <head>
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-TEST"></script>
        <script src="https://static.hotjar.com/c/hotjar-123.js"></script>
      </head>
      <body>{children}</body>
    </html>
  );
}
