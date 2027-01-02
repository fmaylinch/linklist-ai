import { useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { errorText } from "./ui";
import { request } from "./storage";
import { usernameError } from "../lib/handles";
export function Account({
  start = false,
  landing = false,
}: {
  start?: boolean;
  landing?: boolean;
}) {
  const [visible, reveal] = useState(false);
  const [signUp, toggle] = useState(start),
    [error, set] = useState(""),
    [busy, wait] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        wait(true);
        set("");
        try {
          if (signUp) {
            const username = String(fields.username ?? "")
              .trim()
              .toLowerCase();
            const problem = usernameError(username);
            if (problem) throw Error(problem);
            await request("auth/sign-up/email", "POST", {
              name: username,
              email: fields.email,
              password: fields.password,
            });
          } else {
            await request("auth/sign-in/email", "POST", {
              email: fields.email,
              password: fields.password,
            });
          }
          const session = await request("auth/get-session");
          if (!session?.user)
            throw Error(
              "No active session. Check that cookies are enabled and sign in again.",
            );
          sessionStorage.removeItem("demo");
          localStorage.setItem("linklist-auth", String(Date.now()));
          location.reload();
        } catch (err) {
          set(errorText(err));
          wait(false);
        }
      }}
    >
      {landing ? (
        <div className="authTitle">
          <h1>{signUp ? "Create account" : "Sign in"}</h1>
          <p>
            {signUp
              ? "Start a private library for your links."
              : "Access your library across devices."}
          </p>
        </div>
      ) : (
        <p className="hint">
          Your account has its own private library. Demo items stay on this
          device.
        </p>
      )}
      {signUp && (
        <label>
          Username
          <input
            name="username"
            autoComplete="username"
            required
            maxLength={30}
            spellCheck={false}
          />
        </label>
      )}
      <label>
        Email
        <input type="email" name="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <span className="passwordField">
          <input
            type={visible ? "text" : "password"}
            maxLength={128}
            name="password"
            autoComplete={signUp ? "new-password" : "current-password"}
            minLength={8}
            required
            placeholder={
              signUp ? "At least 8 characters" : "Enter your password"
            }
          />
        </span>
      </label>
      <button
        type="button"
        className="togglePassword"
        aria-pressed={visible}
        onClick={() => reveal(!visible)}
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        {visible ? "Hide password" : "Show password"}
      </button>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {signUp ? "Create account" : "Sign in"}
        <ArrowRight size={17} />
      </button>
      <button
        type="button"
        className="textBtn"
        disabled={busy}
        onClick={() => {
          reveal(false);
          toggle(!signUp);
          set("");
        }}
      >
        <span className="hint">
          {signUp ? "Already registered?" : "New to MayLinks?"}
        </span>{" "}
        {signUp ? "Sign in" : "Create account"}
      </button>
    </form>
  );
}
