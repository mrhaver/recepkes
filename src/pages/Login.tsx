import { useState, type FormEvent } from "react";
import { authLinkError, supabase } from "../lib/supabase";
import { appRoot } from "../lib/links";
import { pendingInvite } from "../lib/invite";
import { getLang, LANGUAGES, setLang, t, type Lang } from "../i18n";
import { InstallButton } from "../components/Install";

export default function Login() {
  const invited = pendingInvite();
  const [mode, setMode] = useState<"in" | "up" | "forgot">(
    invited ? "up" : "in",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  // Taal kiezen bij het aanmaken: de app (en de bevestigingsmail) komt meteen in die taal
  const [taal, setTaal] = useState<Lang>(getLang());
  const kiesTaal = (l: Lang) => {
    setLang(l, false);
    setTaal(l);
  };
  const [msg, setMsg] = useState<string | null>(() =>
    authLinkError === "otp_expired"
      ? t(
          "Deze link is verlopen of al gebruikt. Was je je account aan het bevestigen? Probeer gewoon in te loggen. Lukt dat niet, kies dan \"Wachtwoord vergeten?\" voor een nieuwe link.",
        )
      : authLinkError
        ? t("Deze link werkt niet (meer). Probeer het opnieuw.")
        : null,
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    if (mode === "forgot") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: appRoot(),
      });
      setBusy(false);
      setMsg(
        error?.status === 429
          ? t(
              "Er zijn net al te veel mails verstuurd. Probeer het over een tijdje nog eens.",
            )
          : error
            ? error.message
            : t(
                "Als er een account is met dit adres, krijg je zo een mail met een link om een nieuw wachtwoord te kiezen.",
              ),
      );
      return;
    }
    const { data, error } =
      mode === "in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            // Taal bij het account bewaren: de bevestigingsmail komt dan in dezelfde taal
            options: { emailRedirectTo: location.href.split("#")[0], data: { lang: getLang() } },
          });
    setBusy(false);
    if (error)
      setMsg(
        error.message === "Invalid login credentials"
          ? t("E-mail of wachtwoord klopt niet.")
          : error.message,
      );
    else if (mode === "up" && !data.session)
      setMsg(
        t("Check je e-mail om je account te bevestigen, en log daarna in."),
      );
  }

  return (
    <main className="page narrow">
      <div className="hero">
        <img src="icon.svg" alt="" width={88} height={88} />
        <h1>Recepkes</h1>
        <p className="muted">
          {t(
            "Al je recepkes bij elkaar: met boodschappenlijst en weekmenu voor het hele huis.",
          )}
        </p>
      </div>
      <div className="install-login">
        <InstallButton className="full" />
      </div>
      {invited && (
        <p className="notice">
          {t(
            "Je bent uitgenodigd voor een huishouden! Maak een account aan (of log in), dan sluit je daarna meteen aan.",
          )}
        </p>
      )}
      <form className="card stack" onSubmit={submit}>
        {mode === "forgot" && (
          <p className="muted">
            {t(
              "Vul je e-mailadres in. Je krijgt een mail met een link om een nieuw wachtwoord te kiezen.",
            )}
          </p>
        )}
        {mode === "up" && (
          <div className="stack taal-kiezen">
            <span>{t("Taal")}</span>
            <div className="segment" role="radiogroup" aria-label={t("Taal")}>
              {LANGUAGES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={taal === l.id}
                  className={taal === l.id ? "actief" : ""}
                  onClick={() => kiesTaal(l.id)}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <span className="muted small">{t("Je kunt dit later altijd wijzigen onder Meer.")}</span>
          </div>
        )}
        <label>
          {t("E-mail")}
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {mode !== "forgot" && (
          <label>
            {t("Wachtwoord")}
            <input
              type="password"
              autoComplete={mode === "in" ? "current-password" : "new-password"}
              minLength={6}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
        )}
        {msg && <p className="notice">{msg}</p>}
        <button className="primary" disabled={busy}>
          {mode === "in"
            ? t("Inloggen")
            : mode === "up"
              ? t("Account aanmaken")
              : t("Stuur herstellink")}
        </button>
        {mode === "in" && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setMode("forgot");
              setMsg(null);
            }}
          >
            {t("Wachtwoord vergeten?")}
          </button>
        )}
        <button
          type="button"
          className="link"
          onClick={() => {
            setMode(mode === "in" ? "up" : "in");
            setMsg(null);
          }}
        >
          {mode === "in"
            ? t("Nog geen account? Maak er een aan")
            : mode === "up"
              ? t("Ik heb al een account")
              : t("Terug naar inloggen")}
        </button>
      </form>
    </main>
  );
}
