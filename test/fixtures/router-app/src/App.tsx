import { BrowserRouter, Route, Routes } from "react-router-dom";
import Legal from "./pages/Legal";
import Home from "./pages/Home";
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/privacy-policy" element={<Legal kind="privacy" />} />
        <Route path="/terms-of-service" element={<Legal kind="terms" />} />
      </Routes>
    </BrowserRouter>
  );
}
