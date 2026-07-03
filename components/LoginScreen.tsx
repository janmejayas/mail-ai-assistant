export default function LoginScreen() {
  return (
    <div className="login-screen">
      <h1>Mail AI Assistant</h1>
      <p>
        Connect your Gmail account to get started. Your AI co-pilot will be able to read, search,
        compose, and send email on your behalf, driven entirely by natural language.
      </p>
      <a href="/api/auth/google" className="login-btn">
        Connect Gmail
      </a>
    </div>
  );
}
