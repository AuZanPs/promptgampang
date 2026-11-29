-- Sample catalog for local development: pnpm db:seed:local
INSERT INTO products (id, slug, kind, category, title, summary, description, preview_text, prompt_body, price_idr, status) VALUES
('p-launch', 'launch-week-content-kit', 'pack', 'marketing', 'Launch Week Content Kit',
 'Fifty prompts that turn one product into a week of posts, emails and ads.',
 'Feed in your product and audience once, then work through day-by-day prompts for teasers, launch posts, founder stories, objection handling and a follow-up email sequence.',
 'You are a launch strategist. Using the product brief below, write three teaser posts that...',
 NULL, 49000, 'published'),
('p-caption', 'scroll-stopping-captions', 'prompt', 'marketing', 'Scroll-Stopping Captions',
 'One prompt that writes ten captions in your brand voice, with hooks ranked.',
 'Paste three captions you liked and a product photo description. The prompt studies your voice, then writes ten new captions with a ranked list of hooks.',
 'Study the three captions below and describe the voice in five adjectives. Then...',
 'Study the three captions below and describe the voice in five adjectives. Then write ten new captions for [PRODUCT] in that voice. Open each with a different hook type (question, bold claim, number, story, contrast). Rank the hooks by likely stop rate and explain each ranking in one line.',
 15000, 'published'),
('p-pitch', 'investor-update-writer', 'prompt', 'business', 'Investor Update Writer',
 'Turn messy monthly notes into a crisp investor update with asks.',
 'Drop in your metrics, wins, misses and asks in any order. The prompt returns a structured update that leads with the numbers and ends with specific asks.',
 'Act as a seed-stage founder writing a monthly investor update. Here are my raw notes...',
 'Act as a seed-stage founder writing a monthly investor update. From the raw notes below, write: 1) a three-line TL;DR with the key metric first, 2) Highlights, 3) Lowlights with what you are doing about each, 4) Metrics table, 5) Two or three specific asks with names where possible. Keep it under 300 words. Notes: [PASTE NOTES]',
 25000, 'published');

INSERT INTO product_files (id, product_id, r2_key, file_name, size_bytes) VALUES
('f-launch', 'p-launch', 'packs/p-launch/f-launch.zip', 'launch-week-content-kit.zip', 11);
