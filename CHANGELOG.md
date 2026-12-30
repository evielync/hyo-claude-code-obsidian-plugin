# Changelog

## 1.0.6

**The one where we fix the send button on the phone and phone messages not showing on the Mac**

- A message sent from Hyo on the phone sometimes didn't show in the same conversation on the Mac until Obsidian was reloaded. That is fixed: it shows straight away, and anything said on one while the other was away is there when you come back.
- On the phone, tapping send with the keyboard up only closed the keyboard, and you had to tap again to send. That is fixed: one tap sends, then the keyboard closes.

## 1.0.5

**The one where we fix voice and dictation**

- On phone and iPad, you could start a voice call while you were dictating. That is fixed. That button now sends your dictation.

## 1.0.4

**The one where we fix Enter on mobile**

- On your phone and iPad, Return now starts a new line, so you can write lists and paragraphs. Tap the send button when you're ready. With a hardware keyboard, Cmd+Return sends.
- You can send a follow-up from your phone while Claude is still replying. Type it and the stop button turns into send.

## 1.0.3

**The one where Opus 5.6 and Sonnet 5.6 arrive**

- New models: Opus 5.6 and Sonnet 5.6.
- Fixed a bug where if you stopped a turn in the main conversation it would also stop all background tasks. Background tasks now continue.

## 1.0.2

**The one where links open**

- Links in Hyo now open when you click them. Web links and email links in a chat used to do nothing, on desktop and on your phone. That is fixed.
- On desktop, a link to a local HTML page opens in your browser too.

## 1.0.1

**The one where the question box gets fixed**

- When Claude used a question box and you had a subagent running, it would enter an infinite loop where the answers would never be sent. That is fixed.

## 1.0.0

**The one where Hyo comes out of beta**

- **Hyo 1.0 is here.** It's been through a full clean-up for the Obsidian community store, and it's a quarter of the size, so it loads faster.
- **Cmd+Shift+H no longer opens Hyo.** Obsidian's store doesn't let plugins set shortcuts. Open Hyo from the ribbon, or set your own in Settings → Hotkeys.
- **Voice calls are GPT-Live only.** ElevenLabs voice mode is gone, but ElevenLabs is still there for dictation on your phone.
- **Simpler settings.** Setup and General are up front, and adding commands takes a couple of clicks.
- **Fixes:** Excel formulas and big Word files now read properly, and settings changes take effect without restarting Obsidian.

## 0.9.4

**The one where the commands button works straight after this update, too**

- **Commands work the moment you update.** 0.9.3 fixed the commands button for future updates, but the update to 0.9.3 itself could still leave a dead button behind until you restarted Obsidian. Hyo now clears any old buttons as soon as it starts, so commands work straight away.

## 0.9.3

**The one where the commands button works after an update**

- **Commands work again after Hyo updates.** When Hyo updated while your notes were open, the ✨ commands button kept running the old copy of Hyo. It said "Sent to Hyo" and nothing opened until you restarted Obsidian. Now the button always runs the Hyo you have.
- **Hyo tells you when a command's skill is missing.** If a command points at a skill that isn't installed (renamed or deleted), clicking it now tells you which skill it can't find, instead of doing nothing. In Settings → Commands, that skill shows in red so you can pick the right one.

## 0.9.2

**The one where dictation catches every word, and the dock gets a right-click menu**

- **Dictation on GPT-Live now catches every word.** Hyo's dictation now uses OpenAI's newer gpt-transcribe model. The old one shortened short voice messages to about one sentence, so a few sentences of dictation could arrive as five words. Same OpenAI key, nothing to set up.
- **Right-click a conversation in the dock to pin, unpin or close it.** You no longer have to open it, close it, then close the pop-up.

## 0.9.1

**The one where you can see a new reply while subagents are still working**

- **You can see a new reply while subagents are still working.** Before, the conversation stayed green until every subagent finished, so you couldn't tell your agent had replied.
- **Deleted pinned conversations are removed from your pins.** When Claude Code deletes a pinned conversation you haven't used for a while, Hyo now removes it from your pins without showing you a message about it.

## 0.9.0

**The one where Hyo gets a dock, and Fable 5.2**

[Watch Ev walk through the dock](https://www.tella.tv/video/heyo-obsidian-dock-update-c7qhh4ow)

- **NEW 🚀 Hyo now has a persistent dock for chats.** Switch on the dock in settings and all your chats live in a dock on the left or right side of your screen. This means you don't have to be in the Hyo panel to know what is happening in your conversations.
- **See unread chats.** When a reply lands in a conversation you weren't looking at, you can now see that it has an unread reply waiting for you. Making it easier to see what conversations need you.
- **Fable 5.2 is in the model picker,** replacing Fable 5.1. It needs Claude Code 2.1.321 or newer, so if yours is older, Hyo offers to update it for you before your first message.

## 0.8.2

**The one where your conversations get real titles, and your pins stay put**

- **Conversations get proper titles, even when you open with a hello.** Start with "Hi Norm" or "Hey" and Hyo now names the conversation after what you went on to talk about, on your Mac and your phone. A title you've typed yourself is never changed.
- **Fixed: automatic titles work on Windows.** Every conversation was missing its title on Windows.
- **Pinned conversations always show, however old they are.** Before, an older pin could drop off your list once you had plenty of newer conversations.
- **Hyo tells you when pinned conversations have been deleted.** Claude Code deletes conversations you haven't used for a while. If a pinned one is deleted, Hyo now tells you which one, so it doesn't just disappear.

## 0.8.1

**The one where you can steer your agent mid-reply**

- **Steer your agent while it's still working.** Send a message while your agent is replying and a **Send now** button shows on it. Press it and your agent reads it at its next step and changes course, instead of waiting for the whole reply to finish. Works on your Mac and your phone.
- **Close a conversation straight from the bar.** The × beside New conversation closes the one you're in, without opening the list. Pinned conversations stay open, so they don't have one.
- **Open Hyo from a Shortcut.** Hyo has its own link now: `obsidian://hyo?vault=YourVault` opens it on your Mac or your phone, with nothing else to install. Add `&prompt=` and your text to start a new conversation with it waiting in the box, ready for you to send.
- **Fixed:** conversations no longer say they're waiting on you when they aren't. If an approval, question or plan ends without an answer, because you pressed Stop or your agent moved on, it clears on every device.
- **Fixed:** open conversations show when they were really last active. Older ones were showing "just now".

## 0.8.0

**The one where tabs get a makeover and sync between your devices**

[Watch Ev walk through this update](https://www.tella.tv/video/vid_cmvqh2fza00gd02p0ak9d15jf/view)

- **Tabs have been redesigned.** Instead of a row of tabs, there's one button showing the conversation you're in. Tap it to see every open conversation, with your pinned ones at the top. History lives in the second tab, for the conversations you've closed.
- **Pin the conversations you keep coming back to.** Pinned conversations stay at the top of your open list on your Mac and your phone. Unpin one when you're done and it moves to History.
- **Your conversations sync live.** Send a message on your phone and you'll see it, and the reply, on your Mac, and the other way round. Your open conversations are the same on both.
- **Close Hyo on your phone and the work keeps going.** The conversation carries on on your Mac and is there when you come back. Closing a conversation no longer stops a reply or a background job either.
- **Send while your agent is still replying.** Your next message waits its turn and shows as queued on both devices.
- **Your phone works the same as your Mac.** Changing the model, agent, permission mode or effort on your phone changes the conversation you're in, and every device shows what that conversation is really using. The context gauge and Compact now are on your phone too.
- **Long conversations open quickly on your phone.** The newest messages load first, and older ones load as you scroll up.
- **Fixed:** approval requests from background jobs now show up, so a job never sits waiting for an OK you can't see.
- **Fixed:** voice calls no longer show "On screen" cards or a false "process exited" error, and if an error shows during a call, your agent knows what it said.
- **Fixed:** conversations open on your phone even when Hyo's working directory is a different folder from your vault.
- **Fixed:** one tap opens a conversation on your phone, with no more double taps.

## 0.7.0

**The one where voice mode becomes a phone call**

- **Voice mode has had a big upgrade.** It no longer takes over your whole screen. Now it feels like jumping on a quick call with your agent, the way you'd ring a colleague to talk something through.
- **Bring your own voice.** You can now add a custom voice, so your agent sounds the way you want.
- **Your agent keeps working after the call.** Ask for something, end the call, and your agent carries on in the chat until the job is done.
- **Fixed:** long voice notes on your phone no longer time out or get lost.
- **Fixed:** replies no longer disappear, and skills no longer spill into your chat.

## 0.6.10

**The one where the tool calls get out of the way**

- **Choose between a summary or every tool call.** Now you can choose to see every tool call, or switch to a summary that tucks them into one line so they don't clutter up your chat. Summary is on when you update. To see every tool call again, turn on **Show every tool call** in Hyo's settings.
- **Sign in again without leaving the chat.** When your Claude login runs out mid-conversation, you used to get a "Failed to authenticate" error. Now a card shows up instead. Click **Sign in to Claude**, approve it in your browser, and Hyo sends your message again for you.
- **Fixed: updating Claude from the card no longer ends in an error.** After the update, your message sometimes came back with "Claude process exited unexpectedly". It now goes through.

## 0.6.9

**The one where Hyo reads your Word docs**

- **Attach a Word document and Claude reads it.** Drop in a .docx from the attach button, on your Mac or your phone, and Claude gets the full text: headings, bullet points and tables included. Client briefs, contracts and proposals no longer need converting first.
- **Slash commands work on your phone.** Type / in Hyo mobile and you get the same skills you see on your Mac.
- **Running a command from a note opens a fresh chat.** If Hyo was closed when you ran it, the command used to land in your old tab and leave the new one empty. Now it goes straight into the new tab.

## 0.6.8

**The one where Hyo stops switching your model on you**

- **New tabs open on your default model.** A new tab, or a command you run from a note, used to copy the model of whatever tab you were in. If you had Fable open, your next tab was Fable too. Now every new tab starts on the model you set in Settings.
- **Reopened conversations keep their model.** Open a past conversation, or come back to your tabs after restarting Obsidian, and each one carries on with the model it was last using.

## 0.6.7

**The one where Haiku 5.5 arrives**

- **Haiku 5.5 is in the model picker.** Anthropic released it last week, and it holds a full 1M of context. It takes Haiku 4.5's place, so if Haiku 4.5 was your model you are on 5.5 now and there is nothing to change.
- **Haiku 5.5 needs Claude 2.1.293 or newer.** Older versions still answer with it, but they cut long conversations short at 200K. If yours is older, Hyo offers the update when you pick Haiku 5.5. Tap **Update Claude** and it's done.

## 0.6.6

**The one where we fix all the annoying little bugs**

- **One tap switches tabs on your phone.** Long-press a tab to rename it.
- **The message box grows as you type**, so you can see your whole message before you send it. The attach button now says "Photo or file", so you know what it does.
- **Your chat stays where you left it.** Switch to another app and come back, and Hyo opens at the same spot instead of jumping around.
- **The tab bar's scrollbar is gone on desktop.** It used to appear over the tabs when you scrolled sideways and make them hard to click.
- **The history tab only flags conversations that need you.** "Waiting on response" is gone. It marked nearly every conversation, because almost every chat ends with the agent talking. Now a conversation only gets a label when an agent is working or is stuck waiting on your answer. Pin the ones you want to come back to, and mark them done when you've finished.

## 0.6.5

**The one where Sonnet 5.5 arrives**

- **Sonnet 5.5 is in the model picker.** Anthropic released it this week. It takes Sonnet 5's place, so if Sonnet 5 was your model you are on 5.5 now and there is nothing to change.
- **The gateway switch stays off when you turn it off.** On a Mac where mobile access had been on before, "This computer is the gateway" switched itself back on. Now it stays where you put it. If yours came back on in 0.6.4, turn it off once more after updating.

## 0.6.4

**The one where we fix gateway sync across devices**

- **Each computer now has its own gateway switch.** Turning it off on one Mac no longer turns it off on the others, and your phone stays connected to the Mac you choose.
- **Update Claude from your phone.** When a model needs a newer Claude, tap **Update Claude** and your Mac does the update.

## 0.6.3

**The one where Hyo keeps Claude up to date**

- **Hyo updates Claude for you when a model needs a newer version.** Opus 5.5 only works with a recent version of Claude, and on an older one your message came back as a technical error. Now you get a short note saying Claude needs an update, with an **Update Claude** button. Hyo updates it in the background and sends your message again once it's done. If the model you've picked needs a newer Claude than you have, Hyo tells you as soon as you open the chat, so you can update before you run into it. On your phone, the note tells you to open Hyo on your computer, which does the update.

## 0.6.2

**The one where Opus 5.5 moves in**

- **Opus 5.5 is in the model picker.** It takes Opus 5's place in the list, so if Opus 5 was your default you are on 5.5 now and there is nothing to change. Opus 4.8 stays where it is for anyone who still wants it.
- On a live voice call, the transcript, mute and end buttons stay reachable when a card or a permission request comes up. They used to get covered by whatever was on screen.

## 0.6.1

**The one where screenshots on mobile are fixed**

- **Attachments work from your phone and iPad.** Send a screenshot or a PDF from Hyo mobile and Claude can see it, the same as it always could on your Mac. The attach button read the file fine, but the link back to your Mac only ever carried words, so the picture was dropped on the way and you got a line saying it hadn't been sent. Now the whole message goes across, image, PDF and all.

## 0.6.0

**The one where you can actually have a conversation**

- **A second voice engine: GPT-Live.** It's a real call. You talk, it talks, you can cut in whenever you like, and it comes back to you the moment you're done, no waiting for it to finish a monologue. Pick **GPT-Live** in Settings → Voice, paste an OpenAI API key, and you're on.
- **It does the talking, Claude does the work.** The voice is the one you're chatting with. The moment you ask for something that needs your files, your tasks or real work, it hands that to Claude in the same conversation, keeps you company while Claude's on it ("still with it, hang on"), and tells you what came back.
- **Everything said lands in the thread.** Both sides of the call appear as you go. A hand-off shows as "↗ Handed to Claude" and what Claude found is what the voice tells you, so you're never reading the same thing twice. Pick the conversation up by typing later and Claude knows what was said.
- **Pick a voice and hear it first.** Twenty-two voices to choose from, with a **Play sample** button next to the picker so you're not guessing.
- **A Personality box.** One text field that says how the voice should carry itself. There's a sensible default; change it if you want it warmer, drier, or more like you.
- **It greets you when the call connects.** By name, if your agent file or the Personality box tells it who you are, and it varies with the time of day rather than saying the same line every time. If you have more than one agent, it introduces itself as whichever one the tab is set to.
- **A new voice panel.** Voice mode is now one full-screen surface: an orb that turns with whoever's speaking, a soft glow on your own theme's background, and just three controls, transcript, mute, end. You see it from the first moment, with "Connecting…" until the voice speaks.
- **It works on your phone.** Turn voice on in Hyo mobile and your Mac sets up the call for you, so your OpenAI key never needs to be on the phone for calls. The phone gets the same panel, plus a mute button.
- **One key for everything on mobile.** With GPT-Live on, dictation on the phone transcribes through OpenAI too, so you don't need an ElevenLabs key as well.
- **The voice toggle stays put while you're dictating.** While a dictation is recording or transcribing, the voice-mode button is dimmed and does nothing, so a stray tap can't switch modes and lose your take.
- **ElevenLabs is exactly as it was.** Leave the engine on ElevenLabs and nothing changes for you.
- **Your draft survives a model change.** Typing a message and then switching the model, effort or permission mode before sending used to wipe the box, attachments included. It stays put now.

## 0.5.13

**The one where the refresh button works the other way too**

- **Desktop's History screen has a refresh button now.** Turns out it could go stale in the exact same way the phone could — it only re-reads your conversations from disk when Hyo starts up or you close the History screen, so a chat you started on your phone wouldn't show up on your Mac until you closed History and opened it again. Same button that landed on mobile in 0.5.12, now next to desktop's search bar too.

## 0.5.12

**The one where you can find that conversation again**

- **Search your history.** There's a search bar at the top of the History screen now. Start typing and the list narrows to the conversations whose title matches, closed ones included, so the chat from three weeks ago is a few letters away instead of a scroll.
- **Search inside conversations, not just titles.** Tap **Full text** next to the search bar and Hyo looks through what was actually said in every conversation. Each match shows you the line it found, so you can see why it turned up before you open it.
- **A refresh button on the phone.** Started a conversation on your desktop and can't see it on your phone yet? Tap the refresh button next to the search bar and it pulls the latest list from your Mac. On desktop the list reads straight from disk, so it's always current and doesn't need one.

## 0.5.11

**The one where Hyo sets Claude up for you**

- **A new Setup tab that gets you running without ever touching a terminal.** Install Claude Code and sign in to your account straight from inside Hyo. Signing in opens a browser tab to approve — that's the only thing you do by hand. No commands to copy, no terminal window.
- **Hyo now checks Claude by actually running it, not by spotting a file.** The old check could show a green tick for a Claude that was broken or not signed in, then fail the moment you sent a message. Now "ready" means Hyo ran Claude, got its version, and confirmed you're signed in.
- **The first-run screen knows what you actually need.** It tells apart "Claude isn't installed" from "Claude's installed, you just need to sign in", and gives you the one button that fixes it.
- **Auto-detect finds every Claude on your machine and picks one that works** — including installs from nvm, fnm or a path you set yourself, and it sorts out which one to use when you have more than one.

## 0.5.10

**The one where Auto-detect finally finds Claude**

- **Auto-detect now finds Claude Code even when it's installed through a version manager.** If you run Claude through nvm or fnm, or you set your own path in `.zshrc` or `.bashrc`, Auto-detect used to come up empty even though `which claude` worked fine in your terminal. It now asks your own shell the same way your terminal does, so it finds Claude wherever you've actually put it.

## 0.5.9

**The one where Fable 5.1 turns up**

- **Fable 5.1 is in the model picker.** Anthropic's newest top-end model, released this week, ready to select — full 1M context, same as Fable 5 had. It takes Fable 5's spot in the list; if you still want the original, type `claude-fable-5` into the Custom model ID field and it's yours again.

## 0.5.8

**The one where mobile access tells you what's wrong**

- **Mobile access works on Windows.** It never has until now — Hyo only knew where to find Tailscale on a Mac, so Windows users were told Tailscale wasn't installed while it sat running in their system tray. It looks in the right places now.
- **A new "Check mobile access" button.** In Settings → Hyo → Mobile. It tests every part of the connection your phone needs, tells you which one failed and what to do about it, and shows the address your phone should be using. Nothing to type into a terminal.
- **"Starting…" can't hang forever any more.** If something Hyo depends on stops responding, it gives up after ten seconds and says what happened, instead of leaving the status bar spinning all day with nothing to go on.
- **Error messages say something useful.** Every failure names its actual cause and the next step, rather than blaming the nearest likely thing.
- **There's a log when you need one.** Mobile startup writes to `.hyo/mobile.log` in your home folder, so if something does go wrong there's a record of it.

## 0.5.7

**The one where the install error goes away**

- **Adding Hyo through BRAT no longer shows an error.** A voice-models file release on our GitHub repo had a name that BRAT mistook for a plugin version, so fresh installs complained about a missing manifest file (and recent installs still flashed the error even when they worked). The release has a new name BRAT can't misread, and the error is gone for good.
- **Voice mode downloads its models from the new home.** Nothing changes if you've already used voice — the files are cached on your machine. First-time voice users just download from the renamed spot.

## 0.5.6

**The one where the usage meter stops dropping out**

- **The usage bars stay put.** The 5-hour and weekly meters kept falling back to "waiting for credentials" and sitting there stuck. Hyo now reads your live Claude login straight from where Claude Code already keeps it, checks it's still good, and quietly refreshes it when it isn't — so the numbers stay on screen instead of dropping out.

## 0.5.5

**The one where you can put your phone away**

- **A working task keeps working when you leave.** Set Hyo on a job, switch apps, lock the phone, pocket it — the work carries on on your Mac, and when you come back the whole stream is there, finished answer included. A conversation only winds down once it's done and sitting idle with nobody attached.

## 0.5.4

**The one where Commands get a proper home**

- **Each note type has its own screen.** The Commands tab shows a simple list of your note types — click one to see and edit its commands. However many commands you build, there's never a wall to scroll through.
- **Drag to reorder.** Grab the grip on a command row and drag it where you want — the ✨ menu shows commands in the order you set.
- **Removing asks first.** Taking a note type's commands away now asks before doing anything, and the wording is clear that it only removes the buttons — your notes and their type property stay exactly as they are.
- **Cleaner rows.** Each command is a name and the skill it runs, lined up in tidy columns with headers.
- **The extra-instruction field is retired.** Commands are just a name and a skill now. If you'd saved an extra instruction on a command before, it still fires with the command — it just isn't shown.

## 0.5.3

**The one where the Commands page gets a tidy**

- **Each command sits on one clean row.** Name, skill, and extra instruction side by side, grouped under their note type — you can read the whole page at a glance.

## 0.5.2

**The one where mobile access survives updates**

- **Mobile access comes back on its own after a plugin update.** Updating Hyo could briefly leave mobile access showing "not working" until you toggled it off and on. It now retries by itself.
- **Leftover connections get cleaned up.** If a vault's connection point is left behind (say Obsidian closed without tidying up), Hyo now clears it out on the next start, so a phone can never end up talking to the wrong vault.

## 0.5.1

**The one where the phone stops asking so much**

- **"Ask first" on the phone now asks only when it matters.** Safe, read-only tools — searching your vault, reading notes, looking things up on the web — are allowed automatically. Anything that changes something still asks.
- **"Always allow" is remembered.** Tap it once on the phone and that tool stays allowed for every future conversation, not just the current one.

## 0.5.0

**The one where Hyo comes to your phone**

- 🎉 **Hyo now works on your phone.** Turn on mobile access on your desktop and Hyo shows up in the same vault on your phone — your conversations, your history, wherever you are.
- **Setup is simple.** Install Tailscale (a free app that links your devices privately) on both devices, then switch on mobile access in Settings → Mobile. Hyo handles the rest — and the status bar always shows it's on, and when your phone is connected. Full guide: docs.gethyo.co.
- **Voice comes with you.** On the phone it's a walkie-talkie — hold the mic, talk, and Hyo talks back. Desktop keeps full hands-free voice mode.
- **Titles and pins follow you across devices.** Name or pin a conversation on your desktop and it shows up the same way on your phone, and the other way around.
- **New: commands on your notes.** Attach a skill to a note type and every note of that type gets a ✨ button in its header. One click runs the skill on that note — a Summarise button on your meeting notes, a Draft post button on your ideas. Set them up in Settings → Commands.
- **Hyo remembers your open tabs.** Restart Obsidian and the conversations you had open are still open — on your desktop and on your phone.
- **History puts the urgent stuff first.** Conversations that need you, then ones working right now, then ones waiting on a reply.
- **Settings got a tidy.** Five clear tabs — General, Voice, Mobile, Commands, Advanced.

## 0.4.0

**The one where history gets a proper upgrade**

- **History is a full screen now, not a cramped dropdown.** Click the clock and every past conversation opens up in front of you, grouped by day and newest first, each with a peek at the last thing that was said so you know what it is without opening it.
- **See what still needs you.** Every conversation shows where it's up to: needs attention when it's asked you something, waiting on your response, working right now, or done. Filter down to just the ones waiting on you.
- **Pin the ones that matter.** Keep the conversations you come back to at the top so you're not hunting for them.
- **Tidy as you go.** Mark a conversation done to clear it out of the way (it stays in your history), and double-click any title to rename it.

## 0.3.27

**The one where the question cards stop cutting themselves off**

- **Longer answer options now wrap instead of running off the edge.** When Hyo asks you a question and lays out a few choices to pick from, options with a bit more text used to get chopped off at the side so you couldn't read the whole thing. Now they wrap to fit, and you can see every option in full.

## 0.3.26

**The one where we add real-time, two-way voice**

- **Talk to Hyo, and it talks back — no buttons.** Open voice mode and just speak. It listens, works, and replies out loud, the way you'd talk to someone sitting next to you. No holding a key, no "press to start, press to stop" — you just have a conversation.
- **A view built for talking, not reading.** Voice mode has its own screen: a blob in the middle that changes colour with what's happening — listening, thinking, speaking — so you always know where things are without watching text scroll. Flip to the transcript any time to read along.
- **It knows you're listening, so it talks like it.** Instead of reading a wall of notes aloud, it says the short version and puts the detail — lists, drafts, options, numbers — on screen for you to read. You hear a person talking, not a document being narrated.
- **It hands work off without going quiet.** When it needs to dig through your vault or run a task, it stays in the conversation and comes back with the answer the moment it's done — instead of leaving you waiting in silence.
- **First launch downloads a couple of small things.** Voice mode uses two little models to tell when you're speaking and when you've finished a thought — those run right on your machine, so the first time you open it, it grabs them once. After that it's ready instantly.

Watch it in action: https://www.tella.tv/video/new-two-way-voice-mode-in-hi-o-500l

## 0.3.25

**The one where we add Fable 5, and tabs that move**

- **Fable 5 now available:** You can now use Fable, Anthropic's most capable model, from within Hyo
- **A Fable usage bar.** Because Fable draws from a separate slice of your weekly limit and burns through it faster, it has its own bar in the usage panel — click the bars in the status bar to see it.
- **Claude Code's built-in commands, in the slash menu.** Type `/` and you'll find `/usage`, `/cost`, `/context` and `/goal` alongside your own skills.
- **The skills that ship with Claude Code are now findable.** `/deep-research`, `/dataviz`, `/loop` and `/schedule` were always there — they just never appeared in the menu, so nobody knew. `/schedule` is the one to try: it runs an agent in the cloud on a schedule, even with Obsidian closed.
- **Tabs that move.** You can now drag chat tabs to re-order them as well as added functionality for scrolling through them with your mouse wheel.
- **Release notes inside Hyo.** When Hyo updates, a card tells you what changed — and "What's new" in the conversations menu brings it back any time.
- **Fixed: the usage bars had quietly stopped updating.** Hyo kept its own copy of your credentials and preferred it over the live ones, so once that copy expired it kept retrying with a dead token and the bars sat empty. It now reads the live credentials first and throws away its copy the moment it goes stale.

## 0.3.24

### Fixes
- **Fresh installs started on a model that isn't in the picker** — the default was Sonnet 4.5, which was removed from the model list a while back. A new install showed a raw model ID in the status bar with nothing ticked in the picker, which looked broken on first launch. Default is now Sonnet 5. Existing installs are unaffected — your saved model is untouched.

### Improvements
- **Effort now uses the CLI's `--effort` flag where available**, falling back to the `CLAUDE_CODE_EFFORT_LEVEL` environment variable on older CLIs that don't have it. Support is detected from the CLI's own help output rather than a version number, so it stays correct as the CLI changes. The flag can't simply be passed unconditionally: a CLI that doesn't recognise it refuses to start, whereas an unknown environment variable is harmlessly ignored — hence detection plus a fallback rather than one or the other.

## 0.3.23

### Features
- **Reasoning effort selector** — choose how hard the model works before answering, alongside the model itself. An Effort row at the bottom of the model picker opens Low / Medium / High / Max, and the status bar now shows model and effort together. Effort is per-tab, like model and permission mode, and your choice becomes the default for new conversations. Defaults to Medium. Also available in Settings.

### Fixes
- **Context ring sized 1M models as though they were 200K** — Opus 5, Opus 4.8 and Opus 4.7 filled the context ring roughly five times too fast. Because auto-compact is driven by this number, conversations could compact far earlier than necessary. The picker advertised "1M" while the ring independently computed 200K — two separate pieces of logic that silently disagreed whenever a model was added to the list. Context size now has a single source of truth, with the picker's label computed from it, so the two can no longer drift. Limits verified against the models API.
- **Empty "Thinking..." blocks** — current models (Opus 4.7 and later, Sonnet 5) no longer return thinking summaries, so Hyo was rendering a collapsible block that expanded to nothing. Those empty blocks are now hidden; the "Thinking..." indicator still shows while the model is working. If summaries return, they'll display again automatically.

### Internal
- Removed a hardcoded thinking-token budget pinned to every session. It controlled the same thing as the new effort setting and would have silently overridden every selection.
- `hyoDebug(true)` in the developer console now enables verbose logging, which previously existed but could not be switched on.

## 0.3.11

### Fixes
- **Context ring could show 200K on a brand-new Sonnet 5 tab, then correctly show 1M after closing and reopening it** — the CLI reports a more conservative context figure on a freshly-started session (`--session-id`) than on a resumed one (`--resume`), same account, same model. This wasn't just cosmetic: auto-compact is driven by this number, so a fresh tab could trigger unnecessary compaction near 160K instead of the real ~1M ceiling. The displayed/enforced ceiling is now clamped to never drop below what's already known true for the model, so a conservative early report can't cost you context.
- **Permission mode picker (status bar dropdown) still offered the old "default" value** — missed in the 0.3.9 fix. Selecting "Ask first" from the status bar would silently reintroduce the exact CLI-mismatch bug 0.3.9 fixed. Now uses "manual" throughout.

## 0.3.10

### Fixes
- **AskUserQuestion answers were rejected outright** — answering a question box failed with a schema validation error, because Hyo only sent the answers back and dropped the required `questions` field. The CLI rejects any response to AskUserQuestion that doesn't echo the original questions alongside the answers. Fixed.

## 0.3.9

### Fixes
- **Permission prompts and AskUserQuestion stopped working after a Claude Code CLI update** — the CLI renamed its `default` permission mode to `manual`. Hyo was still sending the old value, which the current CLI rejects, breaking the whole permission/question-prompt flow. Existing installs are migrated automatically.
- **"Always Allow" wasn't actually persisting** — clicking Always Allow only granted the permission for that one running session; it was gone the moment you opened a new tab or restarted Obsidian. Grants now save to `.claude/settings.local.json` so they actually stick.

## 0.3.4

### Features
- **Attached vault files now include the full path** — when you use "Attach current file", Claude receives the vault-relative path (e.g. `02 Projects/My Note.md`) not just the filename. Makes it possible for Claude to locate, update, or reference the file without you having to say where it lives.
- **AskUserQuestion UI** — when Claude uses the AskUserQuestion tool, questions now appear as interactive UI with option buttons and free-text input. Claude waits for your answer before continuing (previously it steamrolled through without pausing).
- **Plan mode review** — ExitPlanMode now shows the full plan as formatted markdown with Approve and Reject buttons. EnterPlanMode auto-approves silently.
- **Auto-naming conversations** — new conversations are automatically named based on the first exchange.

### Fixes
- **Usage monitor reliability** — improved credential caching and faster recovery when the usage API is slow or temporarily unavailable. Added fallback when `.credentials.json` is absent (e.g. fresh installs or Claude CLI not yet authenticated).
- **Browse buttons in settings use native file picker** — Browse buttons now open the system file dialog (Electron native) instead of a web input, matching OS conventions.

## 0.2.0

### New: Voice Mode
- **Talk to Claude, hear responses read aloud** — full conversational voice powered by ElevenLabs. Speech-to-text (you speak) + text-to-speech (Hyo speaks).
- **Voice toggle in status bar** — click to switch between text and voice mode. Per-tab, so different conversations can use different modes.
- **Settings: ElevenLabs API key, voice picker, playback speed, auto-speak toggle** — configure once in Hyo settings, voices load from your ElevenLabs account.
- **Streaming TTS with markdown stripping** — responses are cleaned of formatting before speech, and audio streams via ElevenLabs Flash v2.5 for lower latency.
- **Playback controls** — pause, resume, stop, replay last response, and adjustable speed (1×–2×).

### Fixes
- **Auto-generate conversation titles** — setting now properly wired to the session manager.

## 0.1.11

### Fixes
- **"Attach current file" now actually sends the file** — files attached via the paperclip → "Attach current file" were showing as chips in the UI but silently dropped before sending. Root cause: missing `fileType` field on the attachment object, which caused it to be filtered out during message assembly. Fixed.

## 0.1.10

### Fixes
- **Past sessions now found on Windows** — session lookup tries multiple path normalisations to find sessions regardless of how Windows APIs return the vault path.
- **Diagnostic logging** — console now shows which directories are checked when looking for past sessions.

## 0.1.9

### Fixes
- **Past conversations now work on Windows and non-ASCII paths** — the project directory hash has been rewritten to match Claude Code's exact algorithm (`replace(/[^a-zA-Z0-9]/g, "-")` + truncation with hash suffix for long paths). The old code only replaced forward slashes, which meant Windows backslash paths produced a completely wrong directory lookup — every Windows user saw zero past sessions. Also fixes paths containing dots, underscores, or spaces (e.g. `john.doe`, `My Vault`).
- **Symlink and Unicode path resolution** — the plugin now resolves symlinks (`realpathSync`) and normalises Unicode to NFC before hashing, matching Claude Code's internal behaviour. Fixes session lookup failures for vaults on iCloud, Dropbox aliases, or paths with accented characters on macOS.
- **"Always allow" button now works** — the permission response was sending `behavior: "allow_always"` which isn't in Claude Code's schema (only `"allow"` and `"deny"` are valid). Claude silently rejected it. Fixed to send `behavior: "allow"` with an `updatedPermissions` array that adds a session-level allow rule for the tool, plus `decisionClassification: "user_permanent"` — matching how Claude Code's own terminal UI handles it.

### Features
- **One-click session recovery** — when a session is poisoned by an orphaned thinking block (output cap mid-stream truncation), a recovery banner appears on the error message. Click "Recover session and continue" to surgically remove the corrupt entries from the JSONL file and resume. Your last attempted message is prefilled in the input.

## 0.1.8

### Fixes
- **Configurable output token cap** — added a "Max output tokens" setting (Settings → Hyo Plugin → Advanced) that's passed to Claude Code via `CLAUDE_CODE_MAX_OUTPUT_TOKENS`. Default is now 64000 (up from CC's 32000). The previous low cap could truncate large single-shot generations (big HTML files, complex code) and leave an orphaned signed `thinking` block in the session, poisoning every subsequent message with a `messages.N.content.M: thinking blocks cannot be modified` API error. Bumping the default prevents the cap from firing in normal use. Lower to 32000 in settings if using Opus models, which max out at 32k output.

## 0.1.7

### Fixes
- **Accurate context window ring** — usage now read from individual assistant events (not aggregated results), with subagent events filtered out; ratios no longer double-count
- **Auto-detect model context window** — picks up from `modelUsage` so 1M-context models show the correct ceiling
- **Strip inline `<thinking>` tags** — Claude 4.7's adaptive thinking occasionally emits `<thinking>…</thinking>` as text inside a normal response; these are now stripped at render so internal reasoning doesn't leak into the chat
- **Default agent no longer leaks between users** — `data.json` is no longer tracked in git and a migration clears stale `defaultAgent` if no matching agent file exists on disk
- **Past sessions open with your default agent** — previously opened with the generic "Default" regardless of settings

### Features
- **PDF attachments** — PDFs sent as native document blocks, no text extraction
- **Excel/XLSX attachments** — workbooks parsed to CSV using `exceljs` (avoids the SheetJS vulnerability path)
- **Large file attachment routing** — text attachments over ~5k tokens are saved to disk and Claude reads them on demand via the Read tool; messages stay lean and the content benefits from prompt caching on subsequent turns
- **Attachment size on chips** — chips show estimated token size; large (reference-mode) files have a dashed border so routing is visible before sending
- **Auto-cleanup of old attachments** — files older than 1 day are swept on plugin load
- **Auto-compact continuation** — after an auto-compact, Hyo nudges the CLI with "Please continue." so the conversation resumes instead of stalling

## 0.1.6
- **Settings refresh without restart** — changing settings now updates the chat panel immediately (no restart required)
- **Auto-detect CLI path** — new button in settings finds your Claude installation automatically
- **Default agent setting** — choose which agent to use for new conversations in settings
- **Per-field saved indicator** — "✓ Saved" now appears next to the field that changed, not just at the top of settings
- **Fixed agent picker** — removed hardcoded personal defaults; "Default" option is now a clean generic entry
- **Fixed BRAT version mismatch** — manifest version now correctly matches release tag

## 0.1.5
- Agent dot colours now fully hash-generated from agent name (no hardcoded colour map)

## 0.1.4
- Removed hardcoded default agent name from session manager and agent hook

## 0.1.3
- Agent picker hidden when no agent files are configured

## 0.1.2
- Install guide link added to splash screen

## 0.1.1
- Onboarding screen scroll fix (content no longer clips upward)
- "Saved" indicator in settings
- User guide link in settings and splash screen
- Model list updated (Opus 4.7, Sonnet 4.6, Haiku 4.5)

## 0.1.0
- Initial release
- Claude Code CLI integration via stream-json protocol
- Multi-tab conversations
- Tool call display with expandable input/output
- Permission prompts inline in chat
- File attachments (text and images)
- Past sessions browser
- Model and permission mode selector per tab
- Context window ring
- `/compact` command
- Slash command skill picker
