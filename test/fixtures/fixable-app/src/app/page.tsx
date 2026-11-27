export default function Page({ agreed }: { agreed: boolean }) {
  return (
    <main>
      <label><input type="checkbox" name="newsletter" defaultChecked /> Send me marketing emails</label>
      <label><input type="checkbox" name="terms" checked={agreed} readOnly /> I agree to the terms</label>
      <label><input type="checkbox" name="remember" defaultChecked /> Remember this device</label>
      <iframe src="https://www.youtube.com/embed/abc123" title="Demo" />
    </main>
  );
}
