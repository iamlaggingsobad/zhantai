# Privacy

Zhàntái (站臺, formerly LearnTW) is a personal study app. This is what it stores and where.

**Without an account** everything stays in your browser on your device: your decks, progress, notes and settings.

**Your card on Home and stamp book cover**: without an account, the card, cover, signature, name, picture and stamp you pick stay in your browser. With an
account they sync between your devices. A photo of your own is cut to a small square on your device, stays there and is
never sent anywhere, with or without an account. Which cards and covers you earned is kept with your stamps.

**Error reports**: if the app hits a bug, it sends a short report to the app's own server so the bug can be fixed:
the error message, the file and line, the app version and the browser's name (like "Chrome 131 Android"). It never
includes your progress, decks, answers, account or anything that identifies you or your device, and email addresses
or codes in the message are removed first. Reports are kept for at most 90 days.

**Weather in the train window**: the app asks its own server for the weather over Taipei, the same for everyone. The
server gets it from Open-Meteo.com, which never hears from your device. Your location is never asked for.

**Microphone**: only used when you press Record on a speaking question. The recording is kept in memory on your
device so you can play it back, is never sent anywhere, and is gone when you move on.

**Feedback** (Settings, Send feedback): only what you send. Your message as you typed it, a screenshot if you add
one, the app version and browser name, and, unless you switch them off, app details you can read before sending
(screen size, recent errors). No progress, account or device id. Only the newest messages are kept; screenshots only
on the newest 100.

**Help with my account** (Settings, Help with my account; also linked where you sign in): only what you send. The
account name or email you remember, how to reach you, what you need and your message as you typed them, up to three
pictures, made smaller on your device first, the app version and browser name, and, unless you switch them off, the same
app details as feedback. Never send a password, a sign-in code or a sync code: the app's maker never asks for one, and a
message that holds a sync code isn't accepted. Sending it doesn't change or unlock an account.
Only the app's maker can read it, in the admin panel. Pictures are deleted within 7 days of your message being dealt with, and within
30 days of you sending them at the latest; the whole message within 90 days. The database's provider (Cloudflare) can undo a deletion for up to
7 more days; no other copy is made. To limit spam, the server counts messages per internet address for one day (the address stored
hashed, deleted the next day).

**With an account** (Sign in with Google, or a sync code):

- **From Google** the app receives your name, email address and Google's account id. It never sees your Google password.
- **With a sync code** no name or email is asked for, only an optional nickname you choose. The server keeps only a
  hash of the code, so nobody can read the code back from it; your devices keep the code itself so Settings can show it
  again. To limit new accounts, the server counts them per internet address for one day (the address stored hashed,
  deleted the next day). Sync code accounts that never stored any progress are deleted after 30 days,
  unless they may open the book pages.
- **Stored on the server** (Cloudflare D1): that name and email, or your nickname; your study progress per card; your notes; how many
  answers you gave each day; a log of each answer (which word, when, how you did, how long you took); the stamps you
  earned; which parts and exercises of the lessons you finished and where you were in each; the card, name, built-in
  picture and stamp you picked for Home, and your stamp book's cover and the signature you drew in it; what you mark and write on the book pages, and where on them (never the pages themselves); whether you may open the book pages, and which invite link let you in; and sign-in sessions (stored as hashes).
- **Request full access**: if you ask for access to the lessons and book pages, the server keeps the name and the
  optional note you typed, when you asked, how many times, and the answer. The app's maker reads them in the admin
  panel to answer; the public daily summary only counts waiting requests, never names or notes. They are deleted with
  your account.
- **Not stored**: your decks and audio (they stay on your devices), your location, contacts or anything else
  from your Google account.
- **Who can see it**: only you, through your own sign-in (and the app's maker, for a request for full access you sent). It isn't sold, shared or used for ads, and there are no
  analytics or tracking scripts.
- **More than one account on a device**: each one's progress, notes, marks in the books and settings are kept apart in your browser. There is no
  lock between them: anyone using the device can open every account signed in on it. **Remove from this device** signs that
  account out and deletes its progress from the device; what was synced stays in the account.
- **Starting over**: Settings › Sync and backup › **Reset all progress** hides your old progress, and what you marked in the books, on the server and keeps it
  for 30 days, so you can put it back; within a few days after that it is deleted. Each of your devices also keeps its own copy for those 30 days.
- **Deleting it**: Settings › Sync and save files › **Delete account** removes your account and everything stored
  for it on the server straight away. Progress on your devices is left alone.

Questions: open an issue at https://github.com/iamlaggingsobad/zhantai/issues.
