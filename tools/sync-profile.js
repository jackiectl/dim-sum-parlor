/**
 * Pull the single source of truth into this repo.
 *
 * profile.json lives one level up, shared with the CV, the profile README and the 2D site.
 * Vercel only ever clones *this* repo, so a committed copy has to travel with it —
 * hence a copy rather than a symlink. Re-run after editing the upstream file.
 */

const fs = require('fs');
const path = require('path');

const SOURCE = path.resolve(
    __dirname,
    '../../profile-readme/data/profile.json'
);
const DEST = path.resolve(__dirname, '../src/data/profile.json');

if (!fs.existsSync(SOURCE)) {
    console.error(
        `Source of truth not found at ${SOURCE}\n` +
            'This script only works inside the personal_website workspace; ' +
            'the committed copy in src/data/ is what the build actually uses.'
    );
    process.exit(1);
}

// Parse before writing, so a malformed source fails here and not inside webpack.
const parsed = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
fs.writeFileSync(DEST, JSON.stringify(parsed, null, 4) + '\n');

console.log(
    `synced profile.json — ${parsed.research.length} research entries, ` +
        `${parsed.publications.length} publications, ${parsed.timeline.length} timeline rows`
);
