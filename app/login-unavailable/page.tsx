import Link from "next/link";

export default function LoginUnavailablePage() {
  return <main className="auth-page" style={{display:"grid",placeItems:"center"}}>
    <section className="auth-card" style={{gridColumn:"auto",gridRow:"auto",width:"min(100%,440px)",padding:28}}>
      <h1>Google sign-in could not be completed</h1>
      <p>Use an existing authorized Google account. If your account needs additional setup or security verification, contact the shop owner.</p>
      <Link href="/" className="auth-google-button">Try again</Link>
    </section>
  </main>;
}
