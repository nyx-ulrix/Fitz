# User guide

How to use Fitz. To run or deploy it yourself, read [Development](DEVELOPMENT.md).

- [Try it without an account](#try-it-without-an-account)
- [Make your first outfit](#make-your-first-outfit)
- [Add your AI keys](#add-your-ai-keys)
- [Organise the wardrobe](#organise-the-wardrobe)
- [Mix and match by hand](#mix-and-match-by-hand)
- [Plan with friends](#plan-with-friends)
- [Download the source](#download-the-source)

## Try it without an account

1. Open [fitz.liewjiaen.com](https://fitz.liewjiaen.com).
2. Press **Try the demo**.

You get a closet with sample clothes, a colour profile and a Style Jam. Change anything you like. The changes live in your tab only, and go when you reload, close the tab or press **Exit**.

## Make your first outfit

1. **Sign up** and upload a clear photo. The first time, a popup asks for your Gemini key.
2. Check your **colour profile**: skin tone, undertone, contrast and suggested colours.
3. Open **Wardrobe** and add at least one top and one bottom. A dress counts as both.
4. Return to **Home**. Lock any pieces you must wear.
5. Press **Dress me** and describe the occasion. A popup asks for your Agnes key the first time.
6. Swipe through the suggestions, then press **Try it on** for a generated image.

The try-on image is a new picture based on your photo. Faces and fabric details may differ.

<p>
  <img src="media/04-home-mix-and-match.png" width="220" alt="Home with the mix-and-match grid">
  <img src="media/08-dress-me.png" width="220" alt="Dress me dialog">
</p>

## Add your AI keys

The app asks when it needs a key, so you don't have to prepare anything.

| Key | Where to get it | What it unlocks |
| --- | --- | --- |
| Gemini | [Google AI Studio](https://aistudio.google.com/apikey) | Colour profile, checks when you move an item |
| Agnes | Your Agnes AI account | Dress me, Try it on |

Paste the key and save. Your action then continues. Press Esc to cancel.

To change or remove a key, open **Profile → AI keys**. Clear a field and save to remove it. Keys stay in your browser and are sent only with your own AI requests.

## Organise the wardrobe

Sections start closed. Tap one to open it.

- **Add:** upload a photo, then choose a name, category and colour.
- **Edit or delete:** open the item.
- **Move:** drag the item to another section. Gemini checks the photo and may choose a different section. Without a key, your choice is saved as it is.

## Mix and match by hand

| Action | Result |
| --- | --- |
| Swipe a tile | See the next item in that category |
| Tap a tile | Open the picker |
| Tap the lock | Keep that item in every **Dress me** outfit |

Tops and dresses share a tile. Empty categories are hidden. Your selection is still there after a reload.

## Plan with friends

1. Open **Jams** and create one with the event's name and details.
2. Share the code, which looks like `STYLE-1234`.
3. Friends enter the code to join.

A jam shows the event and its members. It doesn't share wardrobes. You can't join a jam from the demo account.

## Download the source

**Profile → Settings → Download React app** gives you the project as a zip. See [Development](DEVELOPMENT.md#source-download).
