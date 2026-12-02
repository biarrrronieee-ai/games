import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config.js";

const isConfigured =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR_PROJECT_ID") &&
  SUPABASE_ANON_KEY.length > 20 &&
  !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY");

const authView = document.querySelector("#auth-view");
const gameView = document.querySelector("#game-view");
const accountBar = document.querySelector("#account-bar");
const authForm = document.querySelector("#auth-form");
const authSubmit = document.querySelector("#auth-submit");
const authMessage = document.querySelector("#auth-message");
const toggleAuth = document.querySelector("#toggle-auth");
const googleSignIn = document.querySelector("#google-sign-in");
const gameButton = document.querySelector("#game-button");
const gameMessage = document.querySelector("#game-message");
const gameInstructions = document.querySelector("#game-instructions");
const roundIndicator = document.querySelector("#round-indicator");
const leaderboard = document.querySelector("#leaderboard");
const appMessage = document.querySelector("#app-message");

let supabase;
let isSignUp = false;
let currentUser;
let phase = "idle";
let roundTimer;
let roundStartedAt = 0;
let roundNumber = 0;
let reactionTimes = [];
const totalRounds = 5;

function showMessage(element, message, type = "") {
  element.textContent = message;
  element.className = `message${type ? ` ${type}` : ""}`;
}

function playerDisplayName(user) {
  return (
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.user_metadata?.display_name ||
    user.email?.split("@")[0] ||
    "Player"
  );
}

function showSignedOut() {
  currentUser = undefined;
  clearTimeout(roundTimer);
  phase = "idle";
  authView.hidden = false;
  gameView.hidden = true;
  accountBar.hidden = true;
}

function showSignedIn(user) {
  currentUser = user;
  authView.hidden = true;
  gameView.hidden = false;
  accountBar.hidden = false;
  document.querySelector("#account-name").textContent = playerDisplayName(user);
  document.querySelector("#player-name").textContent = playerDisplayName(user);
  resetGame();
  loadPlayerStats();
  loadLeaderboard();
}

function renderStats(stats = {}) {
  const xp = Number(stats.xp ?? 0);
  const level = Number(stats.level ?? 1);
  const xpIntoLevel = xp % 500;
  document.querySelector("#player-tier").textContent = stats.tier ?? "Bronze";
  document.querySelector("#player-level").textContent = String(level);
  document.querySelector("#player-xp").textContent = String(xp);
  document.querySelector("#player-best").textContent = String(stats.best_score ?? 0);
  document.querySelector("#xp-progress").style.width = `${(xpIntoLevel / 500) * 100}%`;
  document.querySelector("#xp-caption").textContent = `${xpIntoLevel} / 500 XP to next level`;
}

function renderLeaderboard(rows) {
  leaderboard.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "Scores appear here after the first challenge.";
    leaderboard.append(empty);
    return;
  }

  rows.forEach((row, index) => {
    const item = document.createElement("li");
    const place = document.createElement("span");
    const name = document.createElement("span");
    const score = document.createElement("span");
    place.className = "place";
    name.className = "name";
    score.className = "score";
    place.textContent = String(index + 1).padStart(2, "0");
    name.textContent = row.display_name || "Player";
    score.textContent = String(row.best_score);
    item.append(place, name, score);
    leaderboard.append(item);
  });
}

async function loadPlayerStats() {
  if (!currentUser) return;
  const { data, error } = await supabase
    .from("player_stats")
    .select("xp, level, tier, best_score")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (error) {
    showMessage(appMessage, `Could not load player stats: ${error.message}`, "error");
    return;
  }
  renderStats(data ?? {});
}

async function loadLeaderboard() {
  const { data, error } = await supabase
    .from("player_stats")
    .select("display_name, best_score")
    .order("best_score", { ascending: false })
    .order("updated_at", { ascending: true })
    .limit(10);

  if (error) {
    showMessage(appMessage, `Could not load leaderboard: ${error.message}`, "error");
    return;
  }
  renderLeaderboard(data ?? []);
}

function resetGame() {
  clearTimeout(roundTimer);
  phase = "idle";
  roundNumber = 0;
  reactionTimes = [];
  gameButton.disabled = false;
  gameButton.className = "game-button";
  gameButton.textContent = "Start challenge";
  roundIndicator.textContent = `${totalRounds} rounds`;
  gameInstructions.textContent =
    "Start when you’re ready. Wait for the signal, then click as fast as you can.";
  gameMessage.textContent = "";
}

function beginRound() {
  phase = "waiting";
  roundIndicator.textContent = `Round ${roundNumber + 1} / ${totalRounds}`;
  gameButton.disabled = false;
  gameButton.className = "game-button waiting";
  gameButton.textContent = "Wait for green…";
  gameInstructions.textContent = "Don’t click until the button turns green.";
  roundTimer = setTimeout(() => {
    phase = "ready";
    roundStartedAt = performance.now();
    gameButton.className = "game-button ready";
    gameButton.textContent = "CLICK!";
  }, 900 + Math.random() * 2100);
}

function startChallenge() {
  phase = "running";
  roundNumber = 0;
  reactionTimes = [];
  gameMessage.textContent = "";
  beginRound();
}

async function finishChallenge() {
  phase = "saving";
  const averageMs = reactionTimes.reduce((sum, time) => sum + time, 0) / reactionTimes.length;
  const score = Math.max(0, Math.min(1000, Math.round(1000 - averageMs)));
  gameButton.disabled = true;
  gameButton.className = "game-button running";
  gameButton.textContent = "Saving score…";
  gameMessage.textContent = `Average ${Math.round(averageMs)} ms · Score ${score}`;

  const { data, error } = await supabase.rpc("submit_challenge", {
    p_score: score,
    p_display_name: playerDisplayName(currentUser).slice(0, 24),
  });

  if (error) {
    gameButton.disabled = false;
    gameButton.className = "game-button";
    gameButton.textContent = "Try again";
    phase = "idle";
    showMessage(appMessage, `Your score could not be saved: ${error.message}`, "error");
    return;
  }

  renderStats(data);
  gameButton.disabled = false;
  gameButton.className = "game-button";
  gameButton.textContent = "Play again";
  phase = "idle";
  showMessage(appMessage, "Score saved to your account.", "success");
  await loadLeaderboard();
}

function handleGameClick() {
  if (phase === "idle") {
    startChallenge();
    return;
  }
  if (phase === "waiting") {
    clearTimeout(roundTimer);
    resetGame();
    gameMessage.textContent = "Too soon! Start another challenge when you’re ready.";
    return;
  }
  if (phase !== "ready") return;

  reactionTimes.push(performance.now() - roundStartedAt);
  roundNumber += 1;
  if (roundNumber === totalRounds) {
    finishChallenge();
    return;
  }

  phase = "running";
  gameButton.disabled = true;
  gameButton.className = "game-button running";
  gameButton.textContent = `${roundNumber} / ${totalRounds} complete`;
  gameInstructions.textContent = "Nice. Get ready for the next signal.";
  roundTimer = setTimeout(beginRound, 650);
}

function setAuthMode(signUp) {
  isSignUp = signUp;
  authSubmit.textContent = isSignUp ? "Create account" : "Sign in";
  toggleAuth.textContent = isSignUp ? "Already have an account? Sign in" : "New here? Create an account";
  document.querySelector("#password").autocomplete = isSignUp ? "new-password" : "current-password";
  showMessage(authMessage, "");
}

async function handlePasswordAuth(event) {
  event.preventDefault();
  if (!supabase) return;

  const formData = new FormData(authForm);
  const email = String(formData.get("email"));
  const password = String(formData.get("password"));
  authSubmit.disabled = true;
  showMessage(authMessage, isSignUp ? "Creating your account…" : "Signing in…");

  const result = isSignUp
    ? await supabase.auth.signUp({ email, password })
    : await supabase.auth.signInWithPassword({ email, password });

  authSubmit.disabled = false;
  if (result.error) {
    showMessage(authMessage, result.error.message, "error");
    return;
  }
  if (isSignUp && !result.data.session) {
    showMessage(authMessage, "Check your email to confirm your account, then sign in.", "success");
    setAuthMode(false);
    return;
  }
  if (result.data.user) showSignedIn(result.data.user);
}

async function handleGoogleSignIn() {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin },
  });
  if (error) showMessage(authMessage, error.message, "error");
}

async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    showMessage(appMessage, `Could not sign out: ${error.message}`, "error");
    return;
  }
  showSignedOut();
}

function initialize() {
  if (!isConfigured) {
    showMessage(
      authMessage,
      "Add your Supabase project URL and anon key in src/config.js to enable accounts.",
      "error",
    );
    authSubmit.disabled = true;
    googleSignIn.disabled = true;
    return;
  }

  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user) showSignedIn(session.user);
    else showSignedOut();
  });
}

authForm.addEventListener("submit", handlePasswordAuth);
toggleAuth.addEventListener("click", () => setAuthMode(!isSignUp));
googleSignIn.addEventListener("click", handleGoogleSignIn);
document.querySelector("#sign-out").addEventListener("click", signOut);
gameButton.addEventListener("click", handleGameClick);
document.querySelector("#refresh-leaderboard").addEventListener("click", loadLeaderboard);

initialize();
