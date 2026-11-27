"use client";
export function Card({ go }: { go: () => void }) {
  if (typeof window !== "undefined") localStorage.setItem("auth_token", "x");
  return (
    <div>
      <div className="card" onClick={go}>Open</div>
      <input className="outline-none border" />
      <video src="/intro.mp4" autoPlay />
    </div>
  );
}
