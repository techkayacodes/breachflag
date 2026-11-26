export default function Login({ error }: { error?: string }) {
  return <p role="alert">{error === "missing" ? "No account found with that email" : null}</p>;
}
