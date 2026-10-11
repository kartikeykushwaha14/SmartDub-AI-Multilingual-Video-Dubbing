# samples/

Example inputs and outputs shown in the main README.

```
samples/
├─ en-to-hi/
│   ├─ original-en.mp4     ← the English source video      (you add this)
│   ├─ dubbed-hi.mp4       ← the Hindi dubbed result        (you add this)
│   └─ preview.gif         ← optional silent preview        (made by make-preview.sh)
└─ make-preview.sh
```

## Add your sample

1. Copy your two files into `samples/en-to-hi/` with exactly those names.
2. *(Optional)* make a preview GIF — GitHub shows `.mp4` files as download links, not inline players:
   ```bash
   bash samples/make-preview.sh                  # first 6 s of dubbed-hi.mp4 -> en-to-hi/preview.gif
   bash samples/make-preview.sh en-to-hi/dubbed-hi.mp4 en-to-hi/preview.gif 10 8   # start at 10 s, 8 s long
   ```
   Then uncomment the preview line in the main README's Sample section.
3. Record how it was made (copy into the main README if you like):

   | | |
   |---|---|
   | Speech → Text model | |
   | Translator and quality | |
   | Voice model | |
   | Timing mode | |
   | Hardware / time taken | |

## Before you publish

- **Rights:** only publish a video you own or have permission to share, and respect the speaker's consent.
- **Model terms:** the default voice model's output is non-commercial (CC-BY-NC); say so next to a public sample.
- **Size:** keep the repository light. Over ~25 MB, upload to YouTube or a GitHub Release and link to it instead.
- **Honesty:** if the Hindi version was *not* produced by this app, say what it was made with.
