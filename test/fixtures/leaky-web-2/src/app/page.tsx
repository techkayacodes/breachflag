import ReactPixel from "react-facebook-pixel";
export default function Home() {
  ReactPixel.init("1");
  return <main><a href="/privacy">Privacy</a> <a href="/terms">Terms</a> <button>Delete account</button></main>;
}
