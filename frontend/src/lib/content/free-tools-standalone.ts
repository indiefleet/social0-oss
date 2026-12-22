/**
 * Standalone free tools served at /free-tools/<slug>.
 * scripts/generate-sitemap.mjs reads slug/metaTitle/metaDescription with a regex:
 * keep `metaDescription:` followed by the string on the next line, with no double quotes inside.
 */
import type { FreeToolFaq } from "./free-tools";

export type StandaloneTool = {
  slug: string;
  name: string;
  metaTitle: string;
  metaDescription: string;
  intro: string;
  howTo: string[];
  notes: string[];
  faq: FreeToolFaq[];
};

export const freeToolPath = (slug: string) => `/free-tools/${slug}`;

export const LINKEDIN_FORMATTER: StandaloneTool = {
  slug: "linkedin-text-formatter",
  name: "LinkedIn Font Generator & Text Formatter",
  metaTitle: "LinkedIn Font Generator: Bold, Italic & Underline Text (Free)",
  metaDescription:
    "Free LinkedIn font generator: turn text into bold, italic, underlined or strikethrough fonts and bullet lists that paste into LinkedIn posts. Live preview, no signup.",
  intro:
    "LinkedIn posts have no font or bold button. This generator swaps your letters for Unicode look-alikes (𝗯𝗼𝗹𝗱, 𝘪𝘵𝘢𝘭𝘪𝘤, u̲n̲d̲e̲r̲l̲i̲n̲e̲) that LinkedIn shows as plain text, so the styling survives when you paste it. Select text, pick a style, then copy.",
  howTo: [
    "Write or paste your post.",
    "Select the words you want to style and press Bold, Italic or another button. Press it again to undo.",
    "Check the preview, then copy the post into LinkedIn or schedule it with Social0.",
  ],
  notes: [
    "Use styling for a few words, not whole paragraphs: screen readers spell Unicode letters out or skip them, and LinkedIn search may not match them.",
    "Only A–Z, a–z and digits change. Accented letters, other alphabets and emoji stay as they are.",
    "Works the same in X, Threads, Instagram and Facebook posts.",
  ],
  faq: [
    {
      question: "How do I write bold text on LinkedIn?",
      answer:
        "LinkedIn has no formatting in posts, so bold text is made from Unicode letters that look bold. Select your text here, press Bold, copy the post and paste it into LinkedIn.",
    },
    {
      question: "Is bold Unicode text bad for accessibility?",
      answer:
        "It can be. Screen readers may read each styled letter by its Unicode name or skip it, and search may not find styled words. Keep it to a short heading or key phrase.",
    },
    {
      question: "Does formatted text count against the 3,000-character limit?",
      answer:
        "Yes. Each styled letter still counts as one character in the counter here. Underline and strikethrough add a combining mark to each letter, so LinkedIn may count those words double.",
    },
    {
      question: "Can I schedule the formatted post?",
      answer:
        "Yes. Press Schedule this post and Social0 opens it as a draft with the styling kept, ready for LinkedIn and 8 other networks. The free plan covers 3 accounts.",
    },
  ],
};

export const INSTAGRAM_GRID: StandaloneTool = {
  slug: "instagram-grid-maker",
  name: "Instagram Grid Maker",
  metaTitle: "Instagram Grid Maker: Split a Photo into 3, 6, 9 or 12 Posts (Free) | Social0",
  metaDescription:
    "Split one image into an Instagram profile grid of 3, 6, 9 or 12 tiles in the new 3:4 shape, numbered in posting order. Free, nothing uploaded.",
  intro:
    "Turn one big image into a profile grid that lines up perfectly. Pick 1 to 4 rows, and the tool cuts your image into 3-column tiles in Instagram's 3:4 grid shape (or classic square), numbered in the order to post them.",
  howTo: [
    "Drop in your image and pick how many rows.",
    "Download the tiles. Each one is numbered in posting order.",
    "Post tile 1 first and the highest number last. Instagram shows the newest post top-left, so the picture lines up.",
  ],
  notes: [
    "Since 2025 the profile grid shows posts as 3:4 rectangles, so 3:4 tiles (1080 x 1440) line up without being cropped. Square tiles still work but get trimmed at the sides.",
    "Post all tiles in one go. Anything you post later pushes the grid one tile along.",
    "The image is cut in your browser and never uploaded.",
  ],
  faq: [
    {
      question: "How do I split a picture into a grid for Instagram?",
      answer:
        "Drop the image in, choose rows, download the numbered tiles and post them from 1 upward. With 3 columns and 3 rows you get 9 posts that form one picture on your profile.",
    },
    {
      question: "What size should Instagram grid tiles be?",
      answer:
        "1080 x 1440 px (3:4), the shape the profile grid has used since 2025. For a square grid, use 1080 x 1080 px.",
    },
    {
      question: "In what order do I post the tiles?",
      answer:
        "Start with tile 1 (bottom-right) and finish with the highest number (top-left). Social0 can schedule them a minute apart so you don't have to post by hand.",
    },
  ],
};

export const INSTAGRAM_CAROUSEL: StandaloneTool = {
  slug: "instagram-carousel-splitter",
  name: "Instagram Carousel Splitter",
  metaTitle: "Instagram Carousel Splitter: Seamless Panorama Slides (Free) | Social0",
  metaDescription:
    "Cut a panorama or wide design into 2 to 10 seamless Instagram carousel slides, 4:5 or square, that line up when people swipe. Free, nothing uploaded.",
  intro:
    "Make a seamless carousel: one wide image cut into slides that join up as people swipe. Pick the number of slides and the slide shape, then download them in order.",
  howTo: [
    "Drop in a wide image, like a panorama or a design made for swiping.",
    "Pick how many slides and the slide shape (4:5 portrait or square).",
    "Download the slides and add them to one carousel post in order, 1 first.",
  ],
  notes: [
    "4:5 slides (1080 x 1350) take the most room in the feed.",
    "Your image is scaled to fill the full strip and trimmed evenly at the top and bottom or the ends, so keep important parts away from the edges.",
    "Instagram carousels take up to 20 slides; this tool cuts 2 to 10.",
  ],
  faq: [
    {
      question: "How do I post a panorama on Instagram without it shrinking?",
      answer:
        "Cut it into slides of the same shape and post them as one carousel. Each slide shows full-size, and the panorama joins up as people swipe.",
    },
    {
      question: "What size should seamless carousel slides be?",
      answer:
        "1080 x 1350 px (4:5) each for portrait slides, or 1080 x 1080 px for square. A 3-slide 4:5 panorama starts as a 3240 x 1350 px image.",
    },
    {
      question: "Can I schedule a carousel?",
      answer:
        "Yes. Social0 schedules Instagram carousels; add the slides in order to one post. The free plan covers 3 accounts.",
    },
  ],
};

export const THREAD_MAKER: StandaloneTool = {
  slug: "twitter-thread-maker",
  name: "X (Twitter) Thread Maker",
  metaTitle: "Twitter Thread Maker: Split Long Text into a Thread (Free) | Social0",
  metaDescription:
    "Paste long text and split it into an X (Twitter) thread that breaks at sentences, with optional 1/5 numbering. Also works for Threads and Bluesky. Free.",
  intro:
    "Paste a long post, an article or notes, and get a thread where every post fits. It breaks at the end of sentences, counts characters the way X does (links count 23), and can number posts 1/5, 2/5. Switch to Threads or Bluesky for their limits.",
  howTo: [
    "Paste your text. Leave a blank line wherever you want a new post to start, and turn on that option.",
    "Pick X, Threads or Bluesky and whether to number the posts.",
    "Copy each post, or schedule the whole thread in Social0.",
  ],
  notes: [
    "X: 280 characters per post, links count 23, emoji 2. Threads: 500. Bluesky: 300.",
    "A thread's first post does most of the work. Make it a full thought that makes people want the rest.",
    "Numbering (1/5) helps readers know how long the thread is, but costs about 5 characters per post.",
  ],
  faq: [
    {
      question: "How do I make a thread on X (Twitter)?",
      answer:
        "Write the full text, split it into posts of up to 280 characters, then post the first one and reply to it with the next. This tool does the splitting; Social0 can post the whole thread for you.",
    },
    {
      question: "Where does the tool split my text?",
      answer:
        "At the end of a sentence whenever possible, then between words. It only cuts inside a word when a single word is longer than a whole post.",
    },
    {
      question: "Can I schedule the thread?",
      answer:
        "Yes. Press Schedule this thread and Social0 opens it with every post in place, ready to schedule to X, Threads or Bluesky. The free plan covers 3 accounts.",
    },
  ],
};

export const MEME_VIDEO: StandaloneTool = {
  slug: "meme-video-maker",
  name: "Meme Video Maker",
  metaTitle: "Meme Video Maker: Add a Caption Above Any Clip (Free) | Social0",
  metaDescription:
    "Put a caption bar above your video, the meme format that goes viral on X, Instagram and TikTok. Exports MP4 with sound, in your browser. Free, no signup.",
  intro:
    "Upload a short clip, type the caption and download a meme video with the white caption bar on top, the format that goes viral on X, Instagram Reels and TikTok. It runs in your browser, so your clip is never uploaded.",
  howTo: [
    "Drop in a video up to 60 seconds long.",
    "Type the caption, pick Caption bar, Top & bottom or Subtitle, and set the size.",
    "Press Download. The clip plays through once while it records, then saves as MP4 with sound.",
  ],
  notes: [
    "Use clips you have the right to post. Social0 doesn't host meme templates; you bring your own.",
    "Chrome, Edge and Safari save MP4. Older browsers save WebM, which X, Instagram and TikTok also accept.",
    "Keep this tab open while it records. Free downloads carry a small social0.app badge; sign up free to remove it.",
  ],
  faq: [
    {
      question: "How do I add text above a video for a meme?",
      answer:
        "Upload the clip here, type your caption and download it. The tool adds a white bar on top with your text in bold, sized to fit, and keeps the video and sound underneath.",
    },
    {
      question: "Is the video uploaded to a server?",
      answer: "No. The video is drawn and recorded in your browser and saved straight to your device.",
    },
    {
      question: "Can I schedule the meme to several platforms?",
      answer:
        "Yes. Upload the downloaded video to Social0 and post it to X, Instagram, TikTok, YouTube Shorts and more in one go. The free plan covers 3 accounts.",
    },
  ],
};

export const MEME_IMAGE: StandaloneTool = {
  slug: "meme-generator",
  name: "Meme Generator",
  metaTitle: "Meme Generator: Add Text Anywhere on Your Image (Free) | Social0",
  metaDescription:
    "Free meme maker: upload an image, add as many text boxes as you like, drag them anywhere, change font, colour and outline, and add extra images. JPG or PNG.",
  intro:
    "Upload any image and build your meme: add as many text boxes as you want, drag them anywhere, and style each one with its own font, colour, outline and size. Add more pictures on top, or white space above and below. It all runs in your browser.",
  howTo: [
    "Upload your image (or start from the sample).",
    "Type in the text boxes on the right, add more with + Text, and drag each one into place on the picture.",
    "Press the gear on a text box for font, size, outline, caps and alignment, then download a JPG or PNG.",
  ],
  notes: [
    "Drag the blue corner to resize any text or image. Delete removes the selected one.",
    "Add white space at the top for the caption-bar meme format, then put your text in it.",
    "Use images you have the right to post; Social0 doesn't host meme templates. Free downloads carry a small social0.app badge; sign up free to remove it.",
  ],
  faq: [
    {
      question: "How do I put text anywhere on a meme?",
      answer: "Every text box can be dragged. Click it on the picture and move it, then drag the blue corner to make it bigger or smaller.",
    },
    {
      question: "Can I use the classic Impact meme font?",
      answer: "Yes. New text starts in the classic style: white, all caps, black outline. Switch font per text box between Impact-style, rounded bold, comic, marker and clean.",
    },
    {
      question: "Can I add more than one image?",
      answer: "Yes. Use + Image to place extra pictures on top of the base image, then drag and resize them like text.",
    },
    {
      question: "Is my image uploaded?",
      answer: "No. Everything is drawn in your browser and saved straight to your device.",
    },
  ],
};

export const VIDEO_RESIZER: StandaloneTool = {
  slug: "video-resizer",
  name: "Video Resizer",
  metaTitle: "Video Resizer: Convert Video to 9:16, 4:5 or 1:1 Online (Free) | Social0",
  metaDescription:
    "Reframe any video for Reels, TikTok, Shorts or the feed: 9:16, 4:5, 1:1 or 16:9 with a blurred background, a colour, or a crop. MP4 with sound, in your browser.",
  intro:
    "Turn a landscape clip into a vertical video for Reels, TikTok and Shorts (or the other way round) without cropping off what matters. Keep the whole picture on a blurred copy of itself, put it on a colour, or crop to fill and choose which part stays. It runs in your browser, so your video is never uploaded.",
  howTo: [
    "Drop in a video up to 60 seconds long.",
    "Pick the shape (9:16, 4:5, 1:1 or 16:9) and the background: blurred, a colour, or crop to fill.",
    "Press Download. The clip plays through once while it records, then saves as MP4 with sound.",
  ],
  notes: [
    "Blurred background keeps the whole clip visible, which is the usual look for landscape clips on Reels and TikTok.",
    "Crop to fill uses the whole screen; slide the position to keep the subject in frame.",
    "Chrome, Edge and Safari save MP4; older browsers save WebM. Keep this tab open while it records. Free downloads carry a small social0.app badge; sign up free to remove it.",
  ],
  faq: [
    {
      question: "How do I convert a horizontal video to vertical 9:16?",
      answer:
        "Upload it, choose 9:16 and Blurred background, then download. The whole clip sits in the middle with a blurred copy filling the top and bottom, ready for Reels, TikTok and Shorts.",
    },
    {
      question: "What size is a 9:16 video for Reels and TikTok?",
      answer: "1080 x 1920 px is the full size; this tool records at 720 x 1280, the same shape, which keeps in-browser recording smooth and looks sharp on phones.",
    },
    {
      question: "Is my video uploaded?",
      answer: "No. It is drawn and recorded in your browser and saved straight to your device.",
    },
    {
      question: "Can I post it to several platforms at once?",
      answer: "Yes. Press Post it everywhere and Social0 opens the resized video in a new post for Reels, TikTok, Shorts and more. The free plan covers 3 accounts.",
    },
  ],
};

export const LINK_PREVIEW: StandaloneTool = {
  slug: "link-preview-checker",
  name: "Link Preview Checker",
  metaTitle: "Link Preview Checker: See Your Card on X, LinkedIn, Facebook (Free) | Social0",
  metaDescription:
    "Paste a link to see how its preview card looks on X, LinkedIn, Facebook, Bluesky and Threads, and what to fix in your og:image, title and tags. Free Open Graph checker.",
  intro:
    "Paste any link to see the card it gets on X, LinkedIn, Facebook, Bluesky and Threads before you post it. The checker reads the page's Open Graph and Twitter tags, measures the og:image, and tells you exactly what to fix when a card comes out blank, cropped or with the wrong title.",
  howTo: [
    "Paste a link (your page, a blog post, a product) and press Check.",
    "Compare the cards for each network and read the list of fixes.",
    "Fix the tags on your site, check again, then schedule the post with the link.",
  ],
  notes: [
    "Networks cache previews. After fixing tags, X and LinkedIn may keep showing the old card for a while; LinkedIn's Post Inspector and Facebook's Sharing Debugger can refresh theirs.",
    "The best og:image is 1200 x 630 px (1.91:1), under 5 MB, served over HTTPS.",
    "The checker fetches the page from Social0's servers like a network would; it can't read pages behind a login.",
  ],
  faq: [
    {
      question: "Why does my link show no image on LinkedIn or X?",
      answer:
        "Usually the page has no og:image tag, the image URL doesn't load, or it is too small. Paste the link here: the checker shows which one it is and the exact tag to add.",
    },
    {
      question: "What size should an og:image be?",
      answer: "1200 x 630 px, a 1.91:1 shape. Smaller images show as a small thumbnail, and other shapes get cropped in large cards.",
    },
    {
      question: "What is the difference between og: tags and twitter: tags?",
      answer:
        "Open Graph (og:) tags are read by LinkedIn, Facebook, Bluesky, Threads and others. X reads twitter: tags first and falls back to og: tags, so og: tags plus twitter:card=summary_large_image cover everyone.",
    },
    {
      question: "How do I refresh a preview after changing my tags?",
      answer:
        "Check the link here to confirm the new tags, then use LinkedIn's Post Inspector or Facebook's Sharing Debugger to refresh their copies. X updates on its own after a while.",
    },
  ],
};

const FREE_PLAN = "The free plan connects 3 accounts and publishes 10 posts in total; paid plans are unlimited.";

export const SOCIAL_MEDIA_POSTER: StandaloneTool = {
  slug: "social-media-poster",
  name: "Post to All Social Media at Once",
  metaTitle: "Post to All Social Media at Once: Free Multi-Poster | Social0",
  metaDescription:
    "Write one post and check it against X, LinkedIn, Instagram, Facebook, Threads, TikTok, YouTube, Pinterest, Bluesky and Mastodon as you type, then post it everywhere free.",
  intro:
    "Write your post once and see right away which of the 10 networks it fits: X's 280 characters, Bluesky's 300, Threads' 500 and the rest. When it fits, press Post and Social0 publishes it to every network you picked, now or on a schedule.",
  howTo: [
    "Write or paste your post. Each network's tile turns red if it's too long there.",
    "Tap a tile to leave that network out, or shorten the post until everything fits.",
    "Press Post. Social0 opens the post as a draft; connect your accounts once and publish or schedule it.",
  ],
  notes: [
    "Limits: X 280, Bluesky 300, Threads 500, Pinterest 500, Mastodon 500, Instagram 2,200, LinkedIn 3,000, TikTok 4,000, YouTube 5,000, Facebook 63,206.",
    "Instagram, TikTok and YouTube need a photo or video; add it in Social0 before you post.",
    FREE_PLAN,
  ],
  faq: [
    {
      question: "How do I post to all social media at once?",
      answer:
        "Use a scheduler that connects to every network. Write the post here, check it fits everywhere, then press Post: Social0 publishes it to X, LinkedIn, Instagram, Facebook, Threads, TikTok, YouTube, Pinterest, Bluesky and Mastodon in one go.",
    },
    {
      question: "Is it free?",
      answer: "The checker is free with no signup. Posting uses Social0's free plan: 3 connected accounts and 10 posts, no card.",
    },
    {
      question: "What if my post is too long for X?",
      answer:
        "Shorten it, leave X out, or paste it into the free thread maker to split it into a thread. Social0 can post the thread to X while the full post goes to the other networks.",
    },
    {
      question: "Can I post from ChatGPT or Claude?",
      answer: "Yes. Social0 has an MCP server for ChatGPT and Claude, a CLI and a REST API, all on the free plan.",
    },
  ],
};

export const YOUTUBE_UPLOADER: StandaloneTool = {
  slug: "youtube-video-uploader",
  name: "Free YouTube Video Uploader",
  metaTitle: "Free YouTube Video Uploader and Scheduler | Social0",
  metaDescription:
    "Upload and schedule YouTube videos and Shorts free, and post the same clip to TikTok, Instagram Reels and 6 more networks. Check the description length first.",
  intro:
    "Write your YouTube description here and check it against the 5,000-character limit, plus every other network you want the clip on. Then press Post: Social0 uploads the video to YouTube, now or at a scheduled time, and to TikTok and Instagram Reels too if you like.",
  howTo: [
    "Write the description. YouTube shows roughly the first 150 characters above \"…more\", so lead with the point.",
    "Leave on the networks you want the clip on: Shorts work well on TikTok and Instagram Reels too.",
    "Press Post, add your video in Social0, and publish or schedule it.",
  ],
  notes: [
    "YouTube titles are limited to 100 characters, descriptions to 5,000.",
    "Social0 uploads videos up to 5 minutes and 256 MB; vertical videos up to 3 minutes go out as Shorts.",
    FREE_PLAN,
  ],
  faq: [
    {
      question: "Can I schedule a YouTube video for free?",
      answer:
        "Yes. YouTube Studio can schedule uploads, and Social0's free plan schedules YouTube alongside TikTok, Instagram and 6 more networks from one place.",
    },
    {
      question: "Can I upload one video to YouTube, TikTok and Instagram at once?",
      answer: "Yes. Add the clip once in Social0 and pick YouTube, TikTok and Instagram; each gets its own caption if you want.",
    },
    {
      question: "Does Social0 post YouTube Shorts?",
      answer: "Yes. Vertical videos up to 3 minutes are published as Shorts.",
    },
  ],
};

export const INSTAGRAM_POST_SCHEDULER: StandaloneTool = {
  slug: "instagram-post-scheduler",
  name: "Free Instagram Post Scheduler",
  metaTitle: "Free Instagram Post Scheduler: Check and Schedule Posts | Social0",
  metaDescription:
    "Check your Instagram caption against the 2,200-character limit, then schedule the post free, with the same post going to Facebook, Threads and 6 more networks.",
  intro:
    "Write your caption, check it fits Instagram's 2,200 characters and every other network you post to, then schedule it. Social0 publishes Instagram feed posts, carousels and Reels on time through Instagram's official API.",
  howTo: [
    "Write the caption. The first line or two is all people see before \"…more\".",
    "Keep Facebook and Threads on to cross-post, or tap them off.",
    "Press Post, add your photos or video in Social0, then pick a time.",
  ],
  notes: [
    "Instagram allows 2,200 characters and, since December 2025, 5 hashtags per post.",
    "Needs an Instagram professional account (business or creator); switching is free.",
    "Social0 doesn't post Stories yet; Meta Business Suite can schedule those.",
    FREE_PLAN,
  ],
  faq: [
    {
      question: "Can I schedule Instagram posts for free?",
      answer: "Yes. The Instagram app and Meta Business Suite are free, and Social0's free plan schedules Instagram with 8 other networks.",
    },
    {
      question: "Can I schedule carousels?",
      answer: "Yes. Add the slides in order to one post in Social0.",
    },
    {
      question: "Is scheduling safe for my account?",
      answer: "Yes. Social0 uses Instagram's official API and Meta's login; it never asks for your password.",
    },
  ],
};

export const TWEET_SCHEDULER: StandaloneTool = {
  slug: "tweet-scheduler",
  name: "Free Tweet Scheduler",
  metaTitle: "Free Tweet Scheduler: Check and Schedule X Posts | Social0",
  metaDescription:
    "Count your tweet the way X does (links 23, emoji 2), then schedule it free, with the same post going to Threads, Bluesky, LinkedIn and more.",
  intro:
    "X counts characters its own way: every link is 23 and emoji count 2. This checks your tweet with the same rules, shows whether it also fits Threads, Bluesky and the other networks, and schedules it from Social0's free plan.",
  howTo: [
    "Write the tweet. The X tile shows the count the way X counts it.",
    "Too long? Split it with the thread maker, or leave X out.",
    "Press Post, then publish now or pick a time in Social0.",
  ],
  notes: [
    "Free X accounts get 280 characters; Premium gets 25,000, with the timeline showing the first 280.",
    "Threads (500) and Bluesky (300) usually fit a tweet as it is.",
    FREE_PLAN,
  ],
  faq: [
    {
      question: "How do I schedule a tweet?",
      answer:
        "On x.com, write the post and click the schedule icon under the text box. To schedule X with Threads, Bluesky and LinkedIn at once, write it here and press Post.",
    },
    {
      question: "Can I schedule a thread?",
      answer: "Yes. Use the free thread maker to split long text, then send the whole thread to Social0 to schedule.",
    },
    {
      question: "Is the tweet scheduler free?",
      answer: "Yes. The checker needs no signup, and Social0's free plan schedules posts to 3 connected accounts.",
    },
  ],
};

export const REEL_SCHEDULER: StandaloneTool = {
  slug: "instagram-reel-scheduler",
  name: "Free Instagram Reel Scheduler",
  metaTitle: "Free Instagram Reel Scheduler: Post Reels, TikTok and Shorts | Social0",
  metaDescription:
    "Schedule Instagram Reels free and send the same clip to TikTok and YouTube Shorts. Check the caption against every network's limit first.",
  intro:
    "Write the caption for your Reel and check it against Instagram, TikTok, YouTube and every other network at once. Then schedule the Reel in Social0, and post the same clip as a TikTok and a YouTube Short in the same step.",
  howTo: [
    "Write the caption. Only the first lines show over the video.",
    "Keep TikTok and YouTube on to post the clip there too.",
    "Press Post, add the video in Social0, and schedule it.",
  ],
  notes: [
    "Reels longer than 3 minutes publish, but Instagram doesn't show them to new audiences as much.",
    "Use 9:16 vertical video at 1080 x 1920 for Reels, TikTok and Shorts.",
    FREE_PLAN,
  ],
  faq: [
    {
      question: "Can you schedule Instagram Reels?",
      answer: "Yes, in the Instagram app (More options → Schedule), in Meta Business Suite, or in Social0 with TikTok and YouTube Shorts at the same time.",
    },
    {
      question: "Can I post one video to Reels, TikTok and Shorts?",
      answer: "Yes. Add it once in Social0, pick the three networks, and give each its own caption if you like.",
    },
    {
      question: "Do scheduled Reels get less reach?",
      answer: "There's no public evidence of that. Reach depends on how people respond once it's live.",
    },
  ],
};

export const INSTAGRAM_FONTS: StandaloneTool = {
  slug: "instagram-font-generator",
  name: "Instagram Font Generator",
  metaTitle: "Instagram Font Generator: Fonts for Bio and Captions (Free) | Social0",
  metaDescription:
    "Turn plain text into 20+ fancy fonts for your Instagram bio, captions and names: bold, script, gothic, bubble and more. Copy and paste. Free, no signup.",
  intro:
    "Instagram has no font picker, so fancy fonts are Unicode letters that look like a different typeface. Type your text, see it in 20+ styles at once, and copy the one you like into your bio, caption, name or story. Nothing is uploaded and it works for TikTok, X, LinkedIn, Facebook and WhatsApp too.",
  howTo: [
    "Type or paste your text in the box. Every style updates as you type.",
    "Press Copy next to the font you like.",
    "Paste it into your Instagram bio, name, caption or comment. Use the bio counter to stay under 150 characters.",
  ],
  notes: [
    "Only the letters A to Z, a to z and digits change. Accents, other alphabets and emoji stay as typed.",
    "Fancy fonts are not real fonts: screen readers may read each letter by name and search will not match them. Use them for a name or a few words, not a whole caption.",
    "A few devices show an empty box for rare characters such as the squared and upside-down styles. Check the preview on your phone before you commit.",
    "Your Instagram username cannot use these. It only allows letters, numbers, periods and underscores. The display name and bio can.",
  ],
  faq: [
    {
      question: "How do I change the font on Instagram?",
      answer:
        "You cannot change Instagram's font itself. You paste text made of Unicode characters that look like another font. Type your text here, copy a style, and paste it into your bio, name or caption.",
    },
    {
      question: "Can I use these fonts in my Instagram bio?",
      answer:
        "Yes. The bio and the Name field accept them. Instagram counts each styled letter as a character, and some styles use two code units, so check the counter against the 150-character bio limit.",
    },
    {
      question: "Will these fonts work on every phone?",
      answer:
        "Bold, italic, script, gothic, double-struck and monospace work on current iPhone and Android. Squared, upside-down and a few small-caps letters can show as boxes on older devices.",
    },
    {
      question: "Can I schedule a post that uses them?",
      answer:
        "Yes. Press Schedule this post and Social0 opens your text as a draft with the styling intact. The free plan covers 3 accounts.",
    },
  ],
};

export const INSTAGRAM_USERNAMES: StandaloneTool = {
  slug: "instagram-username-generator",
  name: "Instagram Username Generator",
  metaTitle: "Instagram Username Generator: Ideas That Fit Your Niche (Free) | Social0",
  metaDescription:
    "Get 30 Instagram username ideas from your name or niche, already checked against Instagram's rules (30 characters, letters, numbers, dots, underscores). Free.",
  intro:
    "Type your name, your brand or what you post about, and get 30 username ideas built the way real accounts are named: your word plus a niche, a short prefix or suffix, or a clean separator. Every idea already follows Instagram's rules, and one tap opens instagram.com/name so you can see whether it is taken.",
  howTo: [
    "Enter your name or brand, plus an optional niche word such as travel, fitness or design.",
    "Press Shuffle until a few ideas catch your eye.",
    "Press Check to open the profile page: if it shows Sorry, this page isn't available, the name is free.",
  ],
  notes: [
    "Instagram usernames are 1 to 30 characters, lowercase letters, numbers, periods and underscores. No spaces, no other symbols, and no two periods in a row.",
    "Shorter is better: people type it from memory. Avoid long numbers; one or two digits at most read as a handle, not a bot.",
    "The tool runs in your browser and cannot see which names are taken. The Check link is the real test, and the account app tells you for sure when you save.",
    "Use the same handle on every network where you can, so people find you in one search.",
  ],
  faq: [
    {
      question: "What are the rules for an Instagram username?",
      answer:
        "Up to 30 characters using letters, numbers, periods and underscores. It must be unique and cannot contain spaces. Everything here already follows those rules.",
    },
    {
      question: "How do I know if a username is taken?",
      answer:
        "Open instagram.com/yourname. If the page says it is not available, the name is free. Instagram also tells you when you type the name in Settings.",
    },
    {
      question: "Can I use the same username on other networks?",
      answer:
        "Often, but TikTok, X and others have their own rules and their own taken names. Pick a base word you can get on the networks you care about most.",
    },
    {
      question: "Can I post to every account from one place?",
      answer:
        "Yes. Social0 connects Instagram, TikTok, X, LinkedIn and 5 more and posts to all of them at once. The free plan covers 3 accounts.",
    },
  ],
};

export const INSTAGRAM_LINE_BREAKS: StandaloneTool = {
  slug: "instagram-line-break-generator",
  name: "Instagram Line Break Generator",
  metaTitle: "Instagram Line Break Generator for Bios and Captions (Free) | Social0",
  metaDescription:
    "Keep blank lines and spacing in your Instagram bio or caption. Write it here, copy it with invisible spacers, paste it. Counts the 150 and 2,200 limits. Free.",
  intro:
    "Instagram sometimes collapses blank lines when you paste a bio or caption from a computer. This tool writes your text with an invisible spacer on every empty line, so the gaps survive the paste. Write it, copy it, paste it, and check the counter against the 150-character bio and 2,200-character caption limits.",
  howTo: [
    "Type or paste your text with the line breaks you want.",
    "Press Copy with line breaks.",
    "Paste into your Instagram bio or caption. If the gaps still vanish, edit the bio on your phone, where Instagram keeps them.",
  ],
  notes: [
    "The spacer is an invisible Unicode character (the braille blank). It counts as one character, so it uses a little of your limit.",
    "Instagram changes how it handles blank lines from time to time. If a gap disappears, use the phone app to edit the bio.",
    "Short lines and a blank line between thoughts read better on a phone than one big block.",
  ],
  faq: [
    {
      question: "How do I add a line break in an Instagram bio?",
      answer:
        "In the phone app, press return in the bio box. On a computer, paste text that has an invisible character on each blank line, which this tool adds.",
    },
    {
      question: "Why does Instagram remove my blank lines?",
      answer:
        "It trims empty lines and trailing spaces. A line holding one invisible character is not empty, so it stays.",
    },
    {
      question: "How long can an Instagram bio and caption be?",
      answer: "150 characters for the bio and 2,200 for a caption.",
    },
    {
      question: "Can I schedule the caption with the spacing kept?",
      answer:
        "Yes. Press Schedule this post and Social0 opens your text as a draft with the spacers in place.",
    },
  ],
};

export const BEST_TIME: StandaloneTool = {
  slug: "best-time-to-post",
  name: "Best Time to Post on Social Media",
  metaTitle: "Best Time to Post on Instagram, TikTok, LinkedIn & X (2026) | Social0",
  metaDescription:
    "Best times to post on Instagram, TikTok, LinkedIn, X and Facebook from a 2026 study of 2 billion engagements, converted to your audience's and your own time zone.",
  intro:
    "Pick a platform and the time zone your audience lives in, and see the best posting windows for each weekday in your own time. The windows come from Sprout Social's 2026 study of nearly 2 billion engagements and are given in your audience's local time, so the tool converts them for you. Use them as a starting point, then trust your own analytics.",
  howTo: [
    "Choose the platform.",
    "Pick the time zone where most of your audience lives, and your own time zone.",
    "Schedule posts inside the highlighted windows, then compare against your own results after a few weeks.",
  ],
  notes: [
    "Source: Sprout Social, best times to post study, data from 27 Nov 2025 to 27 Feb 2026, about 307,000 profiles. Times are the audience's local time.",
    "The study lists no weekend windows and no Friday window for Instagram, X or Facebook, so those days show as not listed instead of a guess.",
    "Averages across all industries hide a lot. A B2B account and a gaming account have very different peaks: your own analytics beat any study.",
    "Posting consistently matters more than finding the one perfect minute.",
  ],
  faq: [
    {
      question: "What is the best time to post on Instagram?",
      answer:
        "In the 2026 Sprout Social study, the strongest windows are weekday afternoons: Monday 2 to 4 p.m., Tuesday 1 to 7 p.m., Wednesday 12 to 9 p.m. and Thursday 12 to 2 p.m., in the audience's local time.",
    },
    {
      question: "What is the best time to post on TikTok?",
      answer:
        "The same study points to weekday afternoons and early evenings, for example Tuesday 2 to 6 p.m. and Wednesday 1 to 8 p.m., in the audience's local time.",
    },
    {
      question: "What is the best time to post on LinkedIn?",
      answer:
        "Late morning to mid-afternoon on weekdays, such as Tuesday 11 a.m. to 5 p.m., in your audience's local time.",
    },
    {
      question: "Do these times work for my audience?",
      answer:
        "They are averages. Check your own analytics after a few weeks. Social0 shows how each published post performed so you can see your own pattern.",
    },
    {
      question: "How do I post at the right time without being online?",
      answer:
        "Schedule it. Social0 posts at the exact time you pick in any time zone to up to 10 networks, free for 3 accounts.",
    },
  ],
};

export const MULTI_POSTER_SAMPLE = `We just shipped our free plan: connect 3 accounts and post to X, LinkedIn, Instagram and 6 more networks from one box.

No card. No trial clock.

Write once, check each network's limit, press post.`;


export const X_FONTS: StandaloneTool = {
  slug: "x-font-generator",
  name: "X (Twitter) Font Generator",
  metaTitle: "X (Twitter) Font Generator: Bold, Italic and Fancy Text (Free) | Social0",
  metaDescription:
    "Turn text into 20+ fancy fonts for X (Twitter) posts, bio and display name, with a counter that weighs styled letters the way X does. Copy and paste. Free.",
  intro:
    "X has no font picker, so bold and fancy text on X is Unicode letters that look like another typeface. Type your text, see it in 20+ styles, and copy one into a post, your bio or your display name. The counter uses X's own weighting, so you see what a styled post really costs against the 280-character limit.",
  howTo: [
    "Type or paste your text. Every style updates as you type.",
    "Press Copy next to the style you like.",
    "Paste it into a post, your bio or your display name. Check the counter before you post.",
  ],
  notes: [
    "Only A to Z, a to z and digits change. Accents, other alphabets and emoji stay as typed.",
    "X counts most of these styled letters as 2 characters each, so a fully styled post fits about half as many letters as plain text. Style a few words, not the whole post.",
    "Screen readers may read styled letters one by one, and X search will not match them as normal words. Keep the keyword people search for in plain text.",
    "Your @handle only allows letters, numbers and underscores. The display name and bio accept styled text.",
  ],
  faq: [
    {
      question: "How do I use bold text on X?",
      answer:
        "X has no bold button for regular posts. Type your text here, copy the Bold style and paste it into your post. It is made of Unicode characters that look bold, so it shows the same on every device that has them.",
    },
    {
      question: "Why does styled text use more of my 280 characters?",
      answer:
        "X counts characters outside basic Latin as 2. Styled letters come from the Mathematical Alphanumeric Symbols block, so each one counts double. The counter on this page uses that rule.",
    },
    {
      question: "Can I use these in my X bio or display name?",
      answer:
        "Yes. Both accept them. Your @handle does not: it only allows letters, numbers and underscores.",
    },
    {
      question: "Can I schedule a post that uses them?",
      answer:
        "Yes. Press Schedule this post and Social0 opens your text as a draft with the styling intact. The free plan covers 3 accounts and includes the API, MCP and CLI.",
    },
  ],
};

export const LINKEDIN_FONTS: StandaloneTool = {
  slug: "linkedin-font-generator",
  name: "LinkedIn Font Generator",
  metaTitle: "LinkedIn Font Generator: Bold, Italic and Fancy Text (Free) | Social0",
  metaDescription:
    "Turn text into 20+ fancy fonts for your LinkedIn headline, posts and comments, with counters for the 220-character headline and 3,000-character post. Free.",
  intro:
    "LinkedIn has no font picker, so bold and fancy text is Unicode letters that look like another typeface. Type your text, see it in 20+ styles, and copy one into your headline, a post or a comment. Counters show the 220-character headline and 3,000-character post limits as you type.",
  howTo: [
    "Type or paste your text. Every style updates as you type.",
    "Press Copy next to the style you like.",
    "Paste it into your headline, post or comment on LinkedIn.",
  ],
  notes: [
    "Only A to Z, a to z and digits change. Accents, other alphabets and emoji stay as typed.",
    "Screen readers may read styled letters one by one, and LinkedIn search will not treat them as normal words. Keep your main keyword in plain text, especially in the headline.",
    "Use bold for one hook line or a name, not a whole post: long styled passages are tiring to read.",
    "Need bold inside a longer post? The LinkedIn text formatter lets you style just the words you select.",
  ],
  faq: [
    {
      question: "How do I make text bold on LinkedIn?",
      answer:
        "LinkedIn has no bold button in posts. Type your text here, copy the Bold style and paste it into your post or headline. It is made of Unicode characters that look bold.",
    },
    {
      question: "Can I use fancy fonts in my LinkedIn headline?",
      answer:
        "Yes. The headline accepts them, up to 220 characters. Because search treats styled letters as symbols, keep the job title or keyword you want to be found for in plain text.",
    },
    {
      question: "Do fancy fonts hurt accessibility?",
      answer:
        "They can. Screen readers may read each styled letter by name. Use them sparingly, for a short hook or a name.",
    },
    {
      question: "Can I schedule a LinkedIn post with them?",
      answer:
        "Yes. Press Schedule this post and Social0 opens your text as a draft with the styling intact. The free plan covers 3 accounts.",
    },
  ],
};

export const YOUTUBE_TITLE_CHECKER: StandaloneTool = {
  slug: "youtube-title-checker",
  name: "YouTube Title Checker",
  metaTitle: "YouTube Title Checker: Length, Preview and Cut-Off (Free) | Social0",
  metaDescription:
    "Check a YouTube title for the 100-character limit and where search results may cut it off, see a preview, and spot all-caps words. Free, runs in your browser.",
  intro:
    "Paste a YouTube title and see its length against the 100-character limit, a preview of how it may be cut off in search and on phones, and a short checklist: all-caps words, a number, and how much of the title is shouting. Nothing is uploaded.",
  howTo: [
    "Type or paste your title.",
    "Read the counter and the cut-off preview. Move the part that matters to the front.",
    "Fix anything on the checklist, then upload or schedule the video.",
  ],
  notes: [
    "YouTube allows up to 100 characters in a title.",
    "Where a title is cut off depends on the device, the surface and the width of the letters. Around 60 characters is a common safe length for search results, so treat the preview as a guide, not a promise.",
    "The checklist is a set of common rules of thumb, not a ranking score. Nobody outside YouTube knows how titles are weighed.",
    "Put the words people search for near the start, and keep the promise of the video honest.",
  ],
  faq: [
    {
      question: "How long can a YouTube title be?",
      answer: "100 characters. Anything longer is rejected when you save.",
    },
    {
      question: "How many characters show in YouTube search?",
      answer:
        "It varies by device and layout. Titles over about 60 characters are often shortened with an ellipsis, so put the important words first.",
    },
    {
      question: "Does an all-caps title rank worse?",
      answer:
        "There is no public evidence of a ranking penalty. Several all-caps words can read as shouting and hurt clicks, so use capitals for one word at most.",
    },
    {
      question: "Can I schedule the video to YouTube from here?",
      answer:
        "Social0 uploads and schedules YouTube videos and Shorts alongside TikTok, Instagram and the other networks. The free plan covers 3 accounts.",
    },
  ],
};

const handleFaq = (name: string): FreeToolFaq => ({
  question: `Can I schedule posts to ${name} from here?`,
  answer: `Social0 schedules posts to ${name} and 8 other networks. The free plan covers 3 accounts and includes the API, MCP and CLI.`,
});

export const INSTAGRAM_HANDLE_CHECKER: StandaloneTool = {
  slug: "instagram-handle-checker",
  name: "Instagram Handle Checker",
  metaTitle: "Instagram Handle Checker: Is Your Username Valid? (Free) | Social0",
  metaDescription:
    "Check an Instagram username against the format rules: allowed characters, the 30-character limit and period placement. Free, runs in your browser.",
  intro:
    "Type an Instagram username and see at once whether it breaks the format rules: characters Instagram does not allow, more than 30 characters, or periods in odd places. This checks the format only. It cannot tell you whether the name is taken, so one click opens the profile page on Instagram for that.",
  howTo: [
    "Type or paste the handle you want. A leading @ is ignored.",
    "Fix anything in red. Notes in amber are rules reported by other sources that Instagram does not publish.",
    "Press Open on Instagram to see whether the name is already in use.",
  ],
  notes: [
    "Nothing is sent anywhere: the check runs in your browser and does not look the name up.",
    "As of 2026-12-19 we could not find an Instagram page that lists the full username rules. The 30-character limit and the letters, numbers, periods and underscores set are the rules most widely reported, and the signup field has the final say.",
    "Open on Instagram is a plain link to instagram.com/yourname. If Instagram says the page is not available, the name may be free, but it can also be reserved or banned.",
    "Claim the same name on TikTok, X and YouTube so your handles match.",
  ],
  faq: [
    {
      question: "What characters can an Instagram username have?",
      answer:
        "Letters, numbers, periods and underscores, up to 30 characters in total. Spaces, hyphens, emoji and other symbols are rejected. This is the rule set most widely reported; Instagram's signup field is the final check.",
    },
    {
      question: "Does this tell me if a username is taken?",
      answer:
        "No. It only checks the format. Use the Open on Instagram link to see whether a profile already exists at that name.",
    },
    {
      question: "Can an Instagram username start or end with a period?",
      answer:
        "Most guides say no, and that two periods in a row are not allowed either. Instagram does not publish the rule, so the checker shows it as a note, not an error.",
    },
    handleFaq("Instagram"),
  ],
};

export const TIKTOK_HANDLE_CHECKER: StandaloneTool = {
  slug: "tiktok-username-checker",
  name: "TikTok Username Checker",
  metaTitle: "TikTok Username Checker: Format and Length Rules (Free) | Social0",
  metaDescription:
    "Check a TikTok username against the format rules: allowed characters, the 24-character limit and period placement. Free, runs in your browser.",
  intro:
    "Type a TikTok username and see whether it breaks the format rules: characters TikTok does not allow, more than 24 characters, or a period in the wrong place. This checks the format only. It cannot tell you whether the name is taken, so one click opens the profile page on TikTok for that.",
  howTo: [
    "Type or paste the username you want. A leading @ is ignored.",
    "Fix anything in red. Notes in amber are rules reported by other sources that TikTok does not publish.",
    "Press Open on TikTok to see whether the name is already in use.",
  ],
  notes: [
    "Nothing is sent anywhere: the check runs in your browser and does not look the name up.",
    "As of 2026-12-19 we could not reach a TikTok page that lists the full username rules. The 24-character limit and the letters, numbers, periods and underscores set are the rules most widely reported, and the signup field has the final say.",
    "Open on TikTok is a plain link to tiktok.com/@yourname. A not-found page may mean the name is free, but it can also be banned or reserved.",
    "Claim the same name on Instagram, X and YouTube so your handles match.",
  ],
  faq: [
    {
      question: "What characters can a TikTok username have?",
      answer:
        "Letters, numbers, periods and underscores, up to 24 characters. Spaces, hyphens, emoji and other symbols are rejected. This is the rule set most widely reported; TikTok's signup field is the final check.",
    },
    {
      question: "Does this tell me if a TikTok username is taken?",
      answer:
        "No. It only checks the format. Use the Open on TikTok link to see whether a profile already exists at that name.",
    },
    {
      question: "Can a TikTok username end with a period?",
      answer:
        "Guides widely say no. TikTok does not publish the rule we could reach, so the checker shows it as a note, not an error.",
    },
    handleFaq("TikTok"),
  ],
};

export const YOUTUBE_TAG_GENERATOR: StandaloneTool = {
  slug: "youtube-tag-generator",
  name: "YouTube Tag Generator",
  metaTitle: "YouTube Tag Generator: Tags From Your Title (Free) | Social0",
  metaDescription:
    "Turn a video title into a list of YouTube tags that fits the 500-character limit, with a live counter and one-click copy. Free, runs in your browser.",
  intro:
    "Type your video title or topic and get a list of tags built from its words and phrases, trimmed to fit YouTube's 500-character tag limit. Edit the list, watch the counter, then copy it into YouTube Studio. It runs in your browser and nothing is uploaded.",
  howTo: [
    "Type your video title or topic.",
    "Remove tags that do not fit and add your own, separated by commas.",
    "Copy the list and paste it into the Tags box under Show more in YouTube Studio.",
  ],
  notes: [
    "The limit comes from the YouTube Data API reference: all tags together may be 500 characters, a tag with a space counts 2 extra, and tags over 100 characters, duplicates and single-character tags are silently dropped. The counter follows that rule and counts one character between tags.",
    "YouTube Help says tags play a minimal role in discovery. Title, thumbnail and description matter more, so spend your time there first.",
    "The tags are built from your own words, not from search data. This tool has no keyword volumes and does not claim any.",
    "Use tags that describe the video honestly, including common misspellings of a name in the video.",
  ],
  faq: [
    {
      question: "How many tags can a YouTube video have?",
      answer:
        "There is no fixed tag count. All tags together can use up to 500 characters, according to the YouTube Data API reference.",
    },
    {
      question: "Do YouTube tags help videos rank?",
      answer:
        "YouTube Help says tags play a minimal role in discovery and that the title, thumbnail and description matter more.",
    },
    {
      question: "Do I need a comma or a hashtag?",
      answer:
        "In YouTube Studio you separate tags with commas. Hashtags in the description are a different feature from tags.",
    },
    {
      question: "Can I schedule the video to YouTube from here?",
      answer:
        "Social0 uploads and schedules YouTube videos and Shorts alongside TikTok, Instagram and the other networks. The free plan covers 3 accounts.",
    },
  ],
};

export const STANDALONE_TOOLS: StandaloneTool[] = [LINKEDIN_FORMATTER, THREAD_MAKER, MEME_VIDEO, MEME_IMAGE, VIDEO_RESIZER, LINK_PREVIEW, INSTAGRAM_GRID, INSTAGRAM_CAROUSEL, SOCIAL_MEDIA_POSTER, YOUTUBE_UPLOADER, INSTAGRAM_POST_SCHEDULER, TWEET_SCHEDULER, REEL_SCHEDULER, INSTAGRAM_FONTS, INSTAGRAM_USERNAMES, INSTAGRAM_LINE_BREAKS, BEST_TIME, X_FONTS, LINKEDIN_FONTS, YOUTUBE_TITLE_CHECKER, YOUTUBE_TAG_GENERATOR, INSTAGRAM_HANDLE_CHECKER, TIKTOK_HANDLE_CHECKER];

export const FORMATTER_SAMPLE = `𝗠𝗼𝘀𝘁 𝗳𝗼𝘂𝗻𝗱𝗲𝗿𝘀 𝗽𝗼𝘀𝘁 𝘁𝗼𝗼 𝗹𝗶𝘁𝘁𝗹𝗲.

I posted every weekday for 30 days. What changed:

• Profile views up
• More DMs from people who could actually buy
• I stopped overthinking each post

The trick was 𝘣𝘢𝘵𝘤𝘩𝘪𝘯𝘨: write five on Monday, schedule them, forget them.

What's stopping you from posting daily?`;

export const THREAD_SAMPLE = `Most founders think they need more features. They usually need more posts. I learned this the hard way after shipping for six months and getting almost no signups.

So I tried something simple. I wrote five posts every Monday morning and scheduled them for the week. No posting on the fly, no guessing what to say each day.

Within a month, profile visits went up and people started replying with real questions. A few of them became customers, and none of them came from a launch.

The lesson: distribution is a habit, not an event. Pick a day, batch your posts, schedule them, and get back to building.`;
