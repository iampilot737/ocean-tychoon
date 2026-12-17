# Ocean Tycoon

A 3D ocean survival and raft-building game for solo players and crews of 2–4.

## Single player and multiplayer

Use a current phone, tablet or desktop browser with WebGL 2. Single Player runs entirely in the browser. Multiplayer connects to a room service. After refreshing, choose the same game slot to return to your raft.

### Install on Android

Open the deployed HTTPS game in a regular Chrome tab while online. Tap **Install Game** when Chrome offers it, or use Chrome’s **Install app** or **Add to Home screen** menu. Open the crowned anchor from your launcher. The app requests landscape fullscreen with standalone mode as a fallback.

Let the game load once online. After the service worker has finished installing, you can reopen Single Player offline and continue a saved raft. Saves belong to the same site and browser profile. Clearing site data can erase them. Multiplayer and Battle Mode need a connection. Close all game windows after an online update and reopen to use the new release.

For production, serve the entire Vite dist directory from the site root over HTTPS. Include sw.js, manifest.webmanifest, both PNG icons and assets. The build creates a versioned cache list. Do not cache the multiplayer API. For local tests use npm run build and npm run preview on localhost.

### Run the game locally

1. Install Node.js 24, which includes npm.
2. Open a terminal in this folder, where package.json lives.
3. Run `npm ci` once to download the exact package versions listed in package-lock.json.
4. Run `npm run dev` and open the local address Vite prints.
5. Choose **Single Player** or **Multiplayer**. On desktop, allow the browser to capture the mouse. Escape releases it and pauses the game.

### Touch controls

Turn your phone sideways for more space. Drag the left joystick to walk or swim and push it to the outer edge to sprint. Swipe on the sea to look. Use **Jump** on deck and **Climb** beside the raft. Tap the pause icon to leave or resume.

- Hold **Cast**, release, then tap **Reel in**. The yellow button changes to match the tool you have selected.
- Tap a hotbar item, then tap the yellow button to use it. Select the last slot to build a foundation or upgrade your base.
- Use the hammer button at the top to craft. The bag opens inventory and the camera changes view.
- After crafting a rod, tap its icon and **Cast**. Tap the meter when the white line is in the green area.
- Face a nearby campfire or purifier and tap **Cook** or **Collect** when available.

### Building multiple floors and storing supplies

Press **C** or tap the craft hammer, then choose **Building**. Face the tile you want. Left-click or tap **Place** to build, or right-click or tap **Cancel** to keep your materials. To use something, face it and press **E** or use the on-screen action button.

**Weld a hinge** by placing a door and a support beam on neighbouring tiles on the same deck. Close the door, choose **Building → Weld hinge**, then left-click each highlighted piece in either order. On a touchscreen, use **Select** and **Weld**. The first piece turns gold. Press **E** or tap the door action to swing the beam with the door. Leave room for its arc.

You can also attach stairs, upper floor tiles, windows, chests, fires and purifiers. Each weld joins one piece to a door for free. Repeat with more pieces to move them together. Only selected pieces move. Close the door and select the same pair again to unweld. Removing the door releases its pieces back to their original tiles.

**To build higher**, place an upper floor over the raft and snap stairs beside it. Support beams are optional. Walk up to the landing. Face two clear spaces over your raft, then choose **Stairs** again. The first space holds the next flight and the second holds its landing, marked by a green ring. Turn a corner on each landing to wind the stairs around a small raft. Repeat to add more floors. Remove the highest flight first if you want to take the stairs down.

| Piece | Cost | How to use it |
| --- | --- | --- |
| Support beam | 5 wood + 3 scrap | Includes a walkable landing. Leave an adjacent foundation free for stairs. |
| Stairs | 5 wood | Climb from the low end. Each extra flight includes a landing or connects to an existing one. |
| Upper floor | 3 wood | Build above the raft without a beam. Extend higher decks from any adjacent floor tile or landing. On an upper floor, the new tile is level with your feet. |
| Storage chest | 3 wood + 3 scrap | Choose **Store** or **Take** for one item, or tick **Move whole stack** first. The entire crew can use the chest. |
| Window | 3 wood + 2 plastic | Face the view to place a transparent framed window on any deck. |
| Door | 3 wood + 3 scrap | Face the direction you want to walk through it when placing. Open and close it from either side. |
| Zipline post | 3 wood + 3 rope | Place two posts to link them. Ride from either end. Each new pair makes another line. |

Walk upstairs to place a chest, door, window, zipline post, fire or purifier on the upper floor. Buildings, doors, cables and chest contents stay with the raft when you leave.

### Zombie raids

Zombies arrive every **10 minutes of active play**. You have 30 seconds of warning. The arrow points toward the approaching boat, then the nearest zombie. In a crew, the whole room shares the timer. If everyone takes a break, the timer stops. Solo games save the timer and the zombies still aboard.

- Face a nearby zombie and press **R** or tap **Defend**. You can do this without crafting anything. A regular defence deals 10 damage, or 20 with the sword equipped. The normal sword action also targets zombies during raids.
- Step out of the red rings to avoid damage. The first zombies have 40 HP and deal 12 damage per hit. Armour halves the damage. Each raid brings zombies with more health and shorter rests between attacks. They also hit harder every three raids.
- On **raids 5, 10, 15 and every fifth raid after that**, clear the regular zombies first. Then the boss in the red coat boards. He has twice the health of a regular zombie in that raid and a wider attack ring. Watch his gold health bar and the raid countdown.
- Beat all the zombies within 90 seconds. On regular raids each active surviving player receives **25 each** of wood, plastic, leaves, scrap, rope, food, water, bandages, raw fish and cooked fish, plus **25 coins**. Defeating the boss doubles the total to **50 of each resource and 50 coins** for each active survivor. If the zombies retreat before you defeat them, there is no reward.
- The next raid is timed from the previous arrival. New and existing games without a raid timer begin with a full ten minutes.

### Settings

Select the gear in the main menu or the pause menu. Adjust **Look sensitivity** from 25% to 250% for mouse or touch. At 100% the camera moves at its original speed. Invert vertical look to reverse up and down. Field of view changes how much of the scene you see.

The speaker switch mutes all audio. Music and sound effects have separate volume sliders. **Automatic** graphics adjusts resolution if the game slows down. Choose **Performance** to lower the rendering load or **High** for sharper detail. Changes save on this browser. **Reset settings** restores the defaults and keeps your games.

### Saving and returning to your raft

**Single Player** and **Multiplayer** each have their own **GAME 1**, **GAME 2** and **GAME 3**. Choose an empty slot to start or a saved one to continue. The menu shows how many foundations you built. Press **Escape** or tap pause and choose **Return to menu** or **Leave room** when you finish.

**Delete a solo game** by choosing **Single Player**, tapping **Delete** beside the saved game and confirming the game number. **Cancel** keeps the save. Deletion is permanent and frees that slot for a new game. Other slots, multiplayer rooms and character settings stay intact.

Solo saves include the raft, upgrades, crafting stations, cooking progress, inventory, equipment, coins and survival stats. The game saves after building and inventory changes, every five seconds of play, and on leaving. You return to your last safe spot on the deck or respawn aboard.

In multiplayer the shared raft lives on the server under its original room code. Your browser remembers the slot, code and personal supplies. Joining by code fills an available slot. If all three are taken, keep the extra code to rejoin its raft manually. Avoid using one save in multiple tabs at once. Clearing site data removes your solo worlds, personal supplies and saved room shortcuts. Record room codes before changing devices.

### Playing with a crew

1. Choose **Multiplayer** and an empty game slot labelled **Create room**. Choose **Copy Invite Link** and send it to your friends. Anyone with that link can join while there is a free place.
2. When a friend opens your invite, the game joins your lobby automatically. They can also open **Multiplayer** and enter the six-character room code manually.
3. Each sailor clicks **Set sail**. You can start while you wait for others. The code and crew count appear above the crosshair. Press **Escape** or tap pause to copy the invite link again or leave the room.

Anyone with the public game link can open it. The regular game link opens the main menu. An invite link opens a specific room. Phones and desktops can play together. For local testing, use separate windows on the same Vite server. The local server keeps its rooms in memory.

Everyone shares the deck, machines, floating supplies, shark and base level. Each player has their own supplies, coins and survival stats. Menus pause your own actions while the room continues. At zero health you can respawn on the shared raft. The crew can keep playing when the creator leaves. A disconnected seat expires after 60 seconds. When everyone leaves, the shared raft stays saved and its crafting timers pause. This is cooperative play with trusted players. The server coordinates shared actions, and clients manage their own personal inventories and movement.

### Language, character and camera

Open **Languages** on the main or pause menu to choose English (UK), 简体中文 (Simplified Chinese) or Bahasa Melayu. Choose **Character** to name your sailor and change their skin tone, hair colour, shirt, life jacket and headwear. Drag the preview to rotate it.

Press **V** in game to switch between first-person and third-person views. Your chosen name appears above the character in third person. Leave the field blank to hide it. This browser remembers your name, appearance, camera and language preferences when local storage is available. Use a different empty game slot for a new raft.

### Your first catch

You start each run with 5 food, 5 fresh water, 10 coins and 10 each of wood, plastic, leaves, scrap, bandages, rope and raw fish. You can craft the fishing rod immediately.

A barrel, bottle, bundle of leaves and plank are lined up straight ahead at the start. Hold the left mouse button until the yellow bar fills, release, then right-click once. The hook catches every floating item along its return path. All the supplies and coins are added together when the hook returns. Aim horizontally and use charge to control range. Even an empty hook needs to be reeled back before you can cast again.

| Input                     | Action                                  |
| ------------------------- | --------------------------------------- |
| WASD and mouse            | Walk and look around the raft           |
| Space / Shift             | Jump / sprint, spending stamina         |
| 1–9 or mouse wheel        | Select a hotbar slot                    |
| 1                         | Equip the hook                          |
| 2–5                       | Inspect wood, plastic, leaves and scrap |
| 6 / 7 / 8 then left-click | Eat, drink or apply a bandage           |
| 9 then left-click         | Build a foundation                      |
| 9 then right-click        | Upgrade the base                        |
| M                         | Toggle background music                 |
| Escape                    | Pause and release the mouse             |

Barrels give wood, plastic, scrap and coins. Neither barrels nor crates give food or water. Crates give building materials, a bandage and coins. Bottles give water and plastic. Each catch awards coins. Spend 20 coins, 10 wood, 5 plastic, 5 leaves and 3 scrap per base level. Each level adds two units of casting range and slows hunger. Running out of food or water drains health. At zero health, select **Respawn** to return to your existing raft.

### Inventory, armour and swimming

Press **B** or **I** to open your bag. You can also press **Escape** and click the bag icon. The game pauses while you check your supplies. Choose **Craft** inside the bag to spend **13 scrap** on armour and put it on. If you craft it from the **C** menu, choose **Equip** in the bag. A shield beside the bag shows that you are wearing it. Press **V** to see it on your character. Other sailors see your armour as well. In first person you can see the steel wrist guard.

You can walk or jump off any edge. A shark circles the raft and chases you when you enter the water. Each bite costs **20 HP** or **10 HP** with armour. Swim with **WASD**, then press **Space** by the edge to climb aboard. Select **8** and left-click to use a bandage and recover up to 40 HP.

### Crafting, fishing and fresh water

Press **C** to see recipes and available materials. Choose **Rope** to turn 5 leaves into 1 rope. Craft a reusable **Fishing rod** with 5 wood and 3 ropes. The rod equips automatically. Use **F** to switch back to it later, or **1** for the hook.

Left-click to cast the fishing line. When a fish bites, a white line sweeps back and forth across a meter. **Left-click once while the line is inside the green zone.** The target moves to a new spot each cast. You have four seconds and can wait for another pass. A missed click or running out of time lets the fish escape. Your raw fish count appears at the top of the screen.

In the crafting menu, choose **Place** for a campfire or purifier. Face a free tile on the raft. Left-click to confirm or right-click to cancel without spending materials.

- **Campfire** costs 5 wood. Face it and press **E** to cook one raw fish. After 6 seconds, the fish automatically moves to **Cooked fish** in your bag. Select **6** and left-click to eat it. Cooked fish is used before regular food.
- **Water purifier** costs 5 plastic and 3 scrap. Each machine produces a drink every 30 seconds and stores up to 3. Face it and press **E** to collect water into slot 7.

Select slot 6 or 7 and left-click to eat or drink. Production pauses in single-player menus and continues in multiplayer.

### Expand your raft

Select the hammer with **9** and face an open edge. The preview snaps to the first empty spot alongside the deck. Green means you can build. Red means you need more materials. Each left-click spends **5 wood and 3 plastic** to place a foundation you can walk on immediately. Move onto new tiles to keep extending the raft. Use **1** to return to the hook.

Right-click with the hammer for the separate base upgrade. New runs start with the original 4×4 raft. Islands are scenery.

### Publish with Vercel

Run `npm run build` to create the production files in dist. Run `npm run preview` to check that build locally. Push this folder to your Git repository. In Vercel, choose **Add New → Project**, import the repository and choose the folder containing package.json as the root. Keep the Vite preset and click **Deploy**. vercel.json sets the build command and output folder. Single player needs no environment variables. For multiplayer on Vercel, create a Turso database, apply drizzle/0000_rooms.sql once in its SQL console, and set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel’s server environment before deploying. Keep them private. The hosted ChatGPT Site uses a separate D1 database. Run node --test on Node.js 24 to check the room logic and single-player rules.

### If Create room fails on Vercel

1. Check the Vercel project’s Settings → Environment Variables. Set TURSO_DATABASE_URL to your database URL and TURSO_AUTH_TOKEN to a read/write token for the same database. Enable Production and any preview environments where you need multiplayer. Never use a VITE_ prefix for secrets.
2. In the Turso SQL console, run SELECT name FROM sqlite_master WHERE type='table' AND name='rooms'. If it returns no rows, run the contents of drizzle/0000_rooms.sql once. Leave existing tables intact.
3. Redeploy after changing variables. Try Multiplayer → GAME 1 → Create room. Share the generated code or invite link. If it fails, check the Vercel function logs for /api/rooms. Keep tokens and player data private.

### How the files fit together

- saves.js stores and validates solo worlds, room shortcuts and personal supplies.
- server/rooms.js manages crews, the shared raft, shark, supply claims and station timers.
- network.js and crew.js synchronise game state and draw remote sailors.
- api/rooms.js provides the Vercel endpoint. server/local.js runs the local equivalent.
- index.html and style.css draw the menus and player interface.
- avatar.js draws the player and the customisation preview.
- language.js and translations.json handle the three language choices.
- main.js handles keyboard and mouse input, survival, loot, the hook and the animation loop.
- shark.js controls the shark model, patrol, pursuit and bite damage.
- fishing.js handles the timing challenge.
- crafting.js contains recipes, cooking and water production.
- deck.js tracks connected foundations, open building spots and walkable tiles.
- models.js builds the raft, hook and resources out of Three.js shapes.
- sea.js creates the water, reflections, cloud patterns, lighting and waves.
- Vite packages the JavaScript and local fonts into the dist folder.


### Battle Mode

Select Multiplayer → Battle Mode. Share the room code or invite link, then press Ready once everyone has joined. When all 2–4 players are ready, a three-second countdown locks the room. Each player starts on a different raft with scrap armour equipped, a bow, a sword, 20 arrows and two bandages. Hunger and thirst stay full.

Use WASD to move, Shift to sprint, Space to jump, 1 or 2 to choose a weapon and left click to attack. Swim up to another raft to board it. On a phone, drag on the left to move and on the right to aim. Tap ◎ to attack.

Use E (hook) to gather two wood and one scrap from a nearby crate. Press C (tools) to craft ten arrows for two wood and one scrap, a stronger bow for five wood and two scrap, or a stronger sword for five wood and three scrap. H (bandage) restores up to 40 HP.

The last survivor earns one gold dot. The first player to win **three rounds** wins the tournament. Wins can be in any order. Everyone returns to their own raft with full health and a fresh starting kit after each round. Gathered materials and upgrades reset. Leaving or disconnecting for 15 seconds forfeits your place. If fewer than two players remain before anyone reaches three wins, the tournament is cancelled. Create another room to play again.

On desktop the cursor hides during battle. Use Escape to release the mouse for room and voice controls, then click the ocean to aim again. C opens and closes crafting. Battle gear and progress are separate from survival saves.

## Weather and island treasure

A full day lasts ten minutes of world time. Rain rolls in about 90 seconds into a new world and every four minutes after that. Storms change visibility and waves without damaging your raft. Solo saves keep the time of day. Crew members share their room’s weather.

Open **Crafting** with C or the hammer button and spend 20 wood and 10 scrap on a **Treasure boat**. Choose an island for an automatic crossing. Tap the X marks in the sand until you uncover the chest. Sun Cay holds the Sun crown, Pearl Bay the Pearl circlet and Coral Key the Coral horns.

Each trip is personal, so friends can stay on the raft. Choose **Return to raft** or press Escape. Reuse the boat with **Set sail** in Crafting. Your new headwear equips automatically. Change it under **Character → Headwear**. Unlocks are shared across games in this browser on this device.

## Island eggs

Each island chest also awards one egg per game. Open your bag with B or the backpack button and scroll to **Island eggs**. Feed an egg twice to hatch it. Each feeding uses one food, or one cooked fish if you have no regular food. Revisiting a chest keeps your progress.

- **Sun Cay** gives a dolphin that adds one wood to each successful hook haul.
- **Pearl Bay** gives a turtle that reduces shark damage by 30%, even with armour.
- **Coral Key** gives a penguin that speeds up stamina recovery by 50%.

All three companions can swim alongside your raft at once. They stay with your personal save in solo or co-op. Battle Mode has no pet bonuses.

In co-op, everyone sees your hatched companions swimming around the raft. The icons next to each sailor’s name show which pets belong to them. Their abilities only help their owner.

## Optional room voice chat

Select **Join voice** in the multiplayer lobby or during play and allow the microphone. Everyone who joins voice in that room can hear you, including players who arrive later. Use headphones if you hear an echo. The room server exchanges connection details. Voice audio travels over WebRTC and the game does not record it. Direct connections can expose your network address to other participants.

A green microphone beside a player's name shows who you can hear speaking in co-op and Battle Mode. In third person you can also see your own microphone above your character. The icon responds to audio volume, so loud background sounds may activate it.

Press **K** to join, mute or unmute. **Shift + K** leaves voice. Touch players can use the on-screen buttons. Pausing alone keeps voice active. Switching tabs mutes your microphone. **Settings → Microphone volume** adjusts how loud you sound to others from 0 to 150%. Leave voice to release microphone access.

Installed apps use the same microphone permission as the website on supported devices. If permission is blocked, check your system and browser permissions. If a call drops, keep the game open. **Reconnecting voice…** means the game is retrying that link. You keep your mute setting. After three unsuccessful retries, try a different network and tap **Leave voice**, then **Join voice**. If you see **0/0**, no other crew member has joined voice yet.

### Optional relay for the game owner

Voice defaults to direct connections with free Google and Cloudflare STUN discovery. No provider account is required for automatic retries. Some networks block direct calls. A TURN relay can help in that case. Only enable it if you accept the provider's [usage limits and overage charges](https://developers.cloudflare.com/realtime/turn/faq/). Leave the keys unset to avoid relay charges.

1. In [Cloudflare Realtime → TURN Server](https://dash.cloudflare.com/?to=/:account/realtime/turn), create a TURN key. Save its ID and one-time secret privately.
2. In the Vercel project, add **TURN_KEY_ID** and **TURN_KEY_API_TOKEN** for Production. Use the TURN key ID for the first value and the TURN secret for the second. Keep both server-side. Never use a VITE_ prefix or commit these values.
3. Redeploy Production. Close and reopen the game on both devices. Choose **Join voice** in the same room. A failed link can now use a relay during reconnection. No database changes are needed.

The room service issues temporary credentials only to active voice participants with another voice participant present. Public room codes and per-seat cooldowns do not provide a spending cap. Monitor usage and set provider limits if available. Remove the variables and redeploy to stop issuing new credentials. Issued credentials can remain valid for up to two hours.

## Bow, dash and zipline

- In solo and co-op, spend 5 wood and 2 scrap to craft a bow with 10 arrows. Craft 10 more for 2 wood and 1 scrap. Press **T** or select the bow in Crafting to equip it. Aim with the crosshair and left-click or tap **Shoot**. Arrows can hit zombies on the raft during raids. Between raids, friendly fire applies in co-op. Select slot 1 to return to the hook.
- Press **Q** or tap **Dash** to move one foundation tile in your movement direction, or forwards when standing still. Each dash uses 20 stamina and has a 1.5-second cooldown. Battle Mode uses only the cooldown. You can still dash off an edge.
- Ziplines average twice the normal sprint speed between posts.
