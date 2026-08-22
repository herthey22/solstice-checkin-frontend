// Use this for calls that can fail for TEMPORARY reasons (network blip,
// server briefly unavailable, timeout) — NOT for legitimate results like
// "already checked in" or "not found", which are not failures.
//
// Usage:
//   fetchWithRetry("https://your-api.vercel.app/api/checkin", {
//       method: "POST",
//       headers: { "Content-Type": "application/json" },
//       body: JSON.stringify({ attendeeId: "A001" })
//   })
//   .then(data => { ... })
//   .catch(err => { ... }); // only reached after all retries are exhausted

async function fetchWithRetry(url, options = {}, maxRetries = 3, baseDelay = 500) {
  let delay = baseDelay;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, options);
      if (!response.ok) {
        throw new Error("Request failed with status " + response.status);
      }
      return await response.json();
    } catch (err) {
      const isLastAttempt = attempt === maxRetries;
      console.warn("Attempt " + attempt + " failed:", err.message);

      if (isLastAttempt) {
        throw err; // bubble up — caller decides how to show this to the user
      }

      await new Promise(resolve => setTimeout(resolve, delay));
      delay *= 2; // exponential backoff: 500ms -> 1000ms -> 2000ms ...
    }
  }
}