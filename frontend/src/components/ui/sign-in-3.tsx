"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Headphones,
  LockKeyhole,
  Mail,
  Music2,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import "./sign-in-3.css";

type AuthMode = "signin" | "signup" | "recovery";
type SocialProvider = "google" | "apple" | "custom:soundcloud";

type SignInProps = {
  supabase: any;
  language?: "ru" | "en";
  initialMode?: AuthMode;
  notice?: string;
  onBack?: () => void;
  onAuthenticated?: () => void;
};

const COPY = {
  ru: {
    back: "Назад в UNHEARD",
    eyebrow: "НЕЗАВИСИМАЯ МУЗЫКАЛЬНАЯ СРЕДА",
    signinTitle: "С возвращением.",
    signupTitle: "Твоё место в UNHEARD.",
    recoveryTitle: "Новый пароль.",
    signinText: "Войди, чтобы открывать новую музыку и быть частью сообщества.",
    signupText: "Создай аккаунт и собирай собственную музыкальную историю.",
    recoveryText: "Придумай новый пароль для своего аккаунта.",
    email: "Электронная почта",
    password: "Пароль",
    confirmPassword: "Повтори пароль",
    emailPlaceholder: "name@example.com",
    passwordPlaceholder: "Не менее 8 символов",
    forgot: "Забыли пароль?",
    submitSignin: "Войти в аккаунт",
    submitSignup: "Создать аккаунт",
    submitRecovery: "Сохранить пароль",
    or: "ИЛИ ПРОДОЛЖИТЬ С ПОМОЩЬЮ",
    google: "Продолжить с Google",
    apple: "Продолжить с Apple",
    soundcloud: "Продолжить с SoundCloud",
    noAccount: "Впервые здесь?",
    hasAccount: "Уже есть аккаунт?",
    join: "Присоединиться",
    signin: "Войти",
    loading: "Подождите…",
    passwordMismatch: "Пароли не совпадают.",
    passwordShort: "Пароль должен содержать не менее 8 символов.",
    emailRequired: "Укажи адрес электронной почты.",
    passwordRequired: "Укажи пароль.",
    signupSent: "Аккаунт создан. Проверь почту и подтверди адрес, затем войди.",
    resetSent: "Письмо для восстановления отправлено. Проверь входящие и папку «Спам».",
    recoveryDone: "Пароль обновлён. Теперь войди с новым паролем.",
    unknownError: "Не удалось выполнить вход. Попробуй ещё раз.",
    soundcloudNotReady: "SoundCloud ещё не подключён в настройках авторизации UNHEARD.",
    socialError: "Не удалось начать вход через сервис. Проверь настройки провайдера.",
    panelTitle: "Музыка, которую ещё не услышали.",
    panelText: "Открывай независимых артистов, находи новые звучания и становись частью сообщества, которое ценит музыку.",
    panelFoot: "LISTEN DIFFERENTLY · UNHEARD",
    secure: "Защищённая авторизация",
    secureText: "Твои данные авторизации обрабатываются Supabase. UNHEARD не получает пароль от внешних сервисов.",
  },
  en: {
    back: "Back to UNHEARD",
    eyebrow: "INDEPENDENT MUSIC COMMUNITY",
    signinTitle: "Welcome back.",
    signupTitle: "Your place in UNHEARD.",
    recoveryTitle: "New password.",
    signinText: "Sign in to discover new music and become part of the community.",
    signupText: "Create an account and start building your own music story.",
    recoveryText: "Choose a new password for your account.",
    email: "Email address",
    password: "Password",
    confirmPassword: "Confirm password",
    emailPlaceholder: "name@example.com",
    passwordPlaceholder: "At least 8 characters",
    forgot: "Forgot password?",
    submitSignin: "Sign in",
    submitSignup: "Create account",
    submitRecovery: "Save password",
    or: "OR CONTINUE WITH",
    google: "Continue with Google",
    apple: "Continue with Apple",
    soundcloud: "Continue with SoundCloud",
    noAccount: "New to UNHEARD?",
    hasAccount: "Already have an account?",
    join: "Join now",
    signin: "Sign in",
    loading: "Please wait…",
    passwordMismatch: "Passwords do not match.",
    passwordShort: "Password must be at least 8 characters.",
    emailRequired: "Enter your email address.",
    passwordRequired: "Enter your password.",
    signupSent: "Account created. Check your email to confirm your address, then sign in.",
    resetSent: "Password recovery email sent. Check your inbox and spam folder.",
    recoveryDone: "Password updated. You can now sign in with your new password.",
    unknownError: "Could not complete sign in. Please try again.",
    soundcloudNotReady: "SoundCloud has not been configured in UNHEARD authentication yet.",
    socialError: "Could not start provider sign-in. Check the provider configuration.",
    panelTitle: "Music that hasn't been heard yet.",
    panelText: "Discover independent artists, explore new sounds and join a community that cares about music.",
    panelFoot: "LISTEN DIFFERENTLY · UNHEARD",
    secure: "Secure authentication",
    secureText: "Authentication is handled by Supabase. UNHEARD never receives your password from external providers.",
  },
} as const;

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="unheard-auth-provider-svg">
      <path fill="#4285F4" d="M21.35 12.23c0-.72-.06-1.42-.19-2.09H12v3.96h5.24a4.48 4.48 0 0 1-1.94 2.94v2.42h3.14c1.84-1.7 2.91-4.2 2.91-7.23Z" />
      <path fill="#34A853" d="M12 21.75c2.63 0 4.84-.87 6.45-2.36l-3.14-2.42c-.87.58-1.98.93-3.31.93-2.54 0-4.7-1.72-5.47-4.04H3.29v2.5A9.75 9.75 0 0 0 12 21.75Z" />
      <path fill="#FBBC05" d="M6.53 13.86A5.86 5.86 0 0 1 6.22 12c0-.65.11-1.28.31-1.86v-2.5H3.29A9.75 9.75 0 0 0 2.25 12c0 1.57.38 3.05 1.04 4.36l3.24-2.5Z" />
      <path fill="#EA4335" d="M12 6.1c1.43 0 2.71.49 3.72 1.46l2.79-2.79C16.84 3.17 14.63 2.25 12 2.25a9.75 9.75 0 0 0-8.71 5.39l3.24 2.5C7.3 7.82 9.46 6.1 12 6.1Z" />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="unheard-auth-provider-svg">
      <path fill="currentColor" d="M16.7 12.7c0-2.1 1.7-3.1 1.8-3.2-1-1.5-2.6-1.7-3.2-1.7-1.3-.1-2.6.8-3.3.8-.7 0-1.8-.8-2.9-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.7-.4 6.7 1.1 8.9.7 1.1 1.6 2.3 2.7 2.2 1.1 0 1.5-.7 2.9-.7s1.8.7 2.9.7c1.2 0 1.9-1.1 2.6-2.2.8-1.2 1.1-2.4 1.1-2.5-.1 0-2-.8-2-3.7ZM14.5 6.4c.6-.8 1-1.8.9-2.8-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-1 2.7 1 .1 2.1-.5 2.8-1.3Z" />
    </svg>
  );
}

function SoundCloudMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="unheard-auth-provider-svg">
      <path fill="currentColor" d="M1.2 14.9c-.1 0-.2.1-.2.2l.3 2.6c0 .1.1.2.2.2s.2-.1.2-.2L2 15.1c0-.1-.1-.2-.2-.2h-.6Zm2.1-1.3c-.1 0-.2.1-.2.2l-.2 3.9c0 .1.1.2.2.2s.2-.1.2-.2l.3-3.9c-.1-.1-.2-.2-.3-.2Zm2.2-1.7c-.1 0-.2.1-.2.2l-.2 5.6c0 .1.1.2.2.2s.2-.1.2-.2l.2-5.6c0-.1-.1-.2-.2-.2Zm2.2-1c-.1 0-.2.1-.2.2v6.6c0 .1.1.2.2.2s.2-.1.2-.2v-6.6c0-.1-.1-.2-.2-.2Zm2.2-1.2c-.1 0-.2.1-.2.2v7.8c0 .1.1.2.2.2s.2-.1.2-.2V9.9c0-.1-.1-.2-.2-.2Zm2.1-.2c-.1 0-.2.1-.2.2v8c0 .1.1.2.2.2h8.5a4.1 4.1 0 0 0 0-8.2c-.6 0-1.1.1-1.6.3A6.5 6.5 0 0 0 14 5.7v7.8Z" />
    </svg>
  );
}

const providers: Array<{
  id: SocialProvider;
  labelKey: "google" | "apple" | "soundcloud";
  icon: React.ComponentType;
}> = [
  { id: "google", labelKey: "google", icon: GoogleMark },
  { id: "apple", labelKey: "apple", icon: AppleMark },
  { id: "custom:soundcloud", labelKey: "soundcloud", icon: SoundCloudMark },
];

export function SignIn({
  supabase,
  language = "ru",
  initialMode = "signin",
  notice = "",
  onBack,
  onAuthenticated,
}: SignInProps) {
  const id = React.useId();
  const copy = COPY[language];
  const [mode, setMode] = React.useState<AuthMode>(initialMode);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState(notice);
  const [messageKind, setMessageKind] = React.useState<"error" | "success">("error");

  React.useEffect(() => {
    setMode(initialMode);
    setMessage(notice);
  }, [initialMode, notice]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setPassword("");
    setConfirmPassword("");
    setMessage("");
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) {
      setMessage(copy.unknownError);
      setMessageKind("error");
      return;
    }
    if (mode !== "recovery" && !email.trim()) {
      setMessage(copy.emailRequired);
      setMessageKind("error");
      return;
    }

    if (mode === "recovery") {
      if (password.length < 8) {
        setMessage(copy.passwordShort);
        setMessageKind("error");
        return;
      }
      if (password !== confirmPassword) {
        setMessage(copy.passwordMismatch);
        setMessageKind("error");
        return;
      }
    } else if (!password) {
      setMessage(copy.passwordRequired);
      setMessageKind("error");
      return;
    } else if (mode === "signup" && password.length < 8) {
      setMessage(copy.passwordShort);
      setMessageKind("error");
      return;
    } else if (mode === "signup" && password !== confirmPassword) {
      setMessage(copy.passwordMismatch);
      setMessageKind("error");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      if (mode === "recovery") {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setPassword("");
        setConfirmPassword("");
        setMode("signin");
        setMessage(copy.recoveryDone);
        setMessageKind("success");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin + "/login",
          },
        });
        if (error) throw error;
        setPassword("");
        setConfirmPassword("");
        if (data?.session) {
          setMessageKind("success");
          onAuthenticated?.();
        } else {
          setMessage(copy.signupSent);
          setMessageKind("success");
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        setPassword("");
        setMessageKind("success");
        onAuthenticated?.();
        if (!data?.session) setMessage(copy.unknownError);
      }
    } catch (error: any) {
      setMessage(error?.message || copy.unknownError);
      setMessageKind("error");
    } finally {
      setBusy(false);
    }
  };

  const forgotPassword = async () => {
    if (!supabase) return;
    if (!email.trim()) {
      setMessage(copy.emailRequired);
      setMessageKind("error");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + "/reset-password",
      });
      if (error) throw error;
      setMessage(copy.resetSent);
      setMessageKind("success");
    } catch (error: any) {
      setMessage(error?.message || copy.unknownError);
      setMessageKind("error");
    } finally {
      setBusy(false);
    }
  };

  const signInWithProvider = async (provider: SocialProvider) => {
    if (!supabase || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: provider as any,
        options: {
          redirectTo: window.location.origin + "/",
        },
      });
      if (error) throw error;
    } catch (error: any) {
      const text = String(error?.message || "");
      setMessage(provider === "custom:soundcloud" && /provider|not enabled|unsupported|not found/i.test(text)
        ? copy.soundcloudNotReady
        : text || copy.socialError);
      setMessageKind("error");
    } finally {
      setBusy(false);
    }
  };

  const title = mode === "signup" ? copy.signupTitle : mode === "recovery" ? copy.recoveryTitle : copy.signinTitle;
  const description = mode === "signup" ? copy.signupText : mode === "recovery" ? copy.recoveryText : copy.signinText;

  return (
    <main className="unheard-auth-page">
      <section className="unheard-auth-main">
        <div className="unheard-auth-topbar">
          <button type="button" className="unheard-auth-back" onClick={onBack}>
            <ArrowLeft size={15} />
            <span>{copy.back}</span>
          </button>
          <a className="unheard-auth-wordmark" href="/" aria-label="UNHEARD">UN<span>HEARD</span><sup>®</sup></a>
          <span className="unheard-auth-topbar-spacer" />
        </div>

        <motion.div
          className="unheard-auth-form-wrap"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: "easeOut" }}
        >
          <div className="unheard-auth-emblem"><span><Headphones size={24} /></span><i /></div>
          <div className="unheard-auth-intro">
            <span className="unheard-auth-eyebrow">{copy.eyebrow}</span>
            <h1>{title}</h1>
            <p>{description}</p>
          </div>

          <form className="unheard-auth-form" onSubmit={submit}>
            {mode !== "recovery" && (
              <label className="unheard-auth-field" htmlFor={id + "-email"}>
                <span>{copy.email}</span>
                <span className="unheard-auth-input-wrap">
                  <Mail size={16} />
                  <input
                    id={id + "-email"}
                    type="email"
                    autoComplete="email"
                    placeholder={copy.emailPlaceholder}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </span>
              </label>
            )}

            {mode !== "recovery" && (
              <div className="unheard-auth-password-head">
                <label className="unheard-auth-field-label" htmlFor={id + "-password"}>{copy.password}</label>
                {mode === "signin" && (
                  <button type="button" className="unheard-auth-forgot" onClick={() => void forgotPassword()} disabled={busy}>
                    {copy.forgot}
                  </button>
                )}
              </div>
            )}
            <label className="unheard-auth-field" htmlFor={id + "-password"}>
              {mode === "recovery" && <span>{copy.password}</span>}
              <span className="unheard-auth-input-wrap">
                <LockKeyhole size={16} />
                <input
                  id={id + "-password"}
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  placeholder={copy.passwordPlaceholder}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="unheard-auth-eye"
                  aria-label={showPassword ? (language === "en" ? "Hide password" : "Скрыть пароль") : (language === "en" ? "Show password" : "Показать пароль")}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>

            {(mode === "signup" || mode === "recovery") && (
              <label className="unheard-auth-field" htmlFor={id + "-confirm"}>
                <span>{copy.confirmPassword}</span>
                <span className="unheard-auth-input-wrap">
                  <LockKeyhole size={16} />
                  <input
                    id={id + "-confirm"}
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder={copy.passwordPlaceholder}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    minLength={8}
                    required
                  />
                </span>
              </label>
            )}

            {message && (
              <p className={"unheard-auth-message " + (messageKind === "success" ? "is-success" : "is-error")} role="status">
                {message}
              </p>
            )}

            <button className="unheard-auth-submit" type="submit" disabled={busy}>
              <span>{busy ? copy.loading : mode === "signup" ? copy.submitSignup : mode === "recovery" ? copy.submitRecovery : copy.submitSignin}</span>
              {!busy && <ArrowRight size={17} />}
            </button>
          </form>

          {mode !== "recovery" && (
            <>
              <div className="unheard-auth-divider"><span>{copy.or}</span></div>
              <div className="unheard-auth-providers">
                {providers.map(({ id: provider, labelKey, icon: Icon }) => (
                  <button
                    key={provider}
                    type="button"
                    className={"unheard-auth-provider unheard-auth-provider-" + labelKey}
                    onClick={() => void signInWithProvider(provider)}
                    disabled={busy}
                  >
                    <Icon />
                    <span>{copy[labelKey]}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="unheard-auth-switch">
            {mode === "recovery" ? (
              <button type="button" onClick={() => switchMode("signin")}>{copy.signin}</button>
            ) : mode === "signin" ? (
              <>
                <span>{copy.noAccount}</span>
                <button type="button" onClick={() => switchMode("signup")}>{copy.join}</button>
              </>
            ) : (
              <>
                <span>{copy.hasAccount}</span>
                <button type="button" onClick={() => switchMode("signin")}>{copy.signin}</button>
              </>
            )}
          </div>

          <div className="unheard-auth-security">
            <ShieldCheck size={15} />
            <span><b>{copy.secure}</b>{copy.secureText}</span>
          </div>
        </motion.div>

        <div className="unheard-auth-bottom">UNHEARD® <span>·</span> LISTEN DIFFERENTLY</div>
      </section>

      <aside className="unheard-auth-visual">
        <div className="unheard-auth-visual-noise" />
        <div className="unheard-auth-orbit unheard-auth-orbit-one" />
        <div className="unheard-auth-orbit unheard-auth-orbit-two" />
        <div className="unheard-auth-visual-content">
          <div className="unheard-auth-visual-mark"><Music2 size={19} /><span>UNHEARD</span><Sparkles size={15} /></div>
          <div className="unheard-auth-visual-art">
            <div className="unheard-auth-art-disc"><div /><span>U</span></div>
            <div className="unheard-auth-art-lines"><i /><i /><i /><i /><i /><i /><i /></div>
          </div>
          <span className="unheard-auth-visual-kicker">INDEPENDENT BY NATURE</span>
          <h2>{copy.panelTitle}</h2>
          <p>{copy.panelText}</p>
          <div className="unheard-auth-visual-footer"><span>{copy.panelFoot}</span><span>01 / 01</span></div>
        </div>
      </aside>
    </main>
  );
}

export default SignIn;
