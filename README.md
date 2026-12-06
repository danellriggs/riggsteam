# The Riggs Team website: riggsteamlending.com

The site has 31 pages plus the live-rate buydown calculator. Live rates need a small piece of server code (a "Netlify Function"), and functions only deploy from GitHub, not from drag-and-drop. So the site lives in GitHub, and Netlify publishes it from there.

The **dist** folder is your website. Everything inside it goes into GitHub.

---

## Part 1: Put the files on GitHub

**1. Create a GitHub account** at github.com (free), if you don't have one.
- *Why:* GitHub stores your site's files and keeps a history of every change.
- *Success looks like:* you can see your profile page.
- *If it fails:* check your email for GitHub's verification link.

**2. Create a repository.** Click **+** (top right), then **New repository**. Name it `riggsteamlending`. Choose **Private**. Check **Add a README file**. Click **Create repository**.
- *Why:* this is the folder Netlify will read your site from.
- *Success looks like:* a page titled riggsteamlending with one file, README.md.
- *If it fails:* the name may be taken in your account. Try `riggsteamlending-site`.

**3. Upload the site.** Click **Add file**, then **Upload files**. Open the **dist** folder on your computer, select **everything inside it** (not the dist folder itself), and drag it onto the page. Click **Commit changes**.
- *Why:* this puts all 31 pages, the calculator and the live-rate code into GitHub.
- *Success looks like:* at the top level of the repository you see `index.html`, `netlify.toml`, an `assets` folder, a `netlify` folder and folders like `va-loans`.
- *If it fails:* if the `netlify` folder didn't come through (some browsers skip folders), add the rate code by hand in step 4.

**4. Check the live-rate file (or create it by hand).** Click into `netlify`, then `functions`. You should see `mnd-rates.mjs`.
If it's missing: go back to the top of the repository, click **Add file**, then **Create new file**, and paste this path exactly into the name box:

```
netlify/functions/mnd-rates.mjs
```

The slashes create the folders automatically. There must be **no spaces** anywhere in the path. Then open `dist/netlify/functions/mnd-rates.mjs` on your computer in a text editor, copy everything, paste it into the big box, and click **Commit changes**.
- *Why:* this is the code that pulls today's Mortgage News Daily rates.
- *Success looks like:* the path netlify › functions › mnd-rates.mjs shows at the top of the file.
- *If it fails:* make sure the name is exactly `mnd-rates.mjs` (with the dash, ending in .mjs).

---

## Part 2: Connect GitHub to Netlify

**5.** Log in at app.netlify.com. Click **Add new site**, then **Import an existing project**, then **GitHub**. Approve access, then pick the `riggsteamlending` repository.
- *Why:* now every change you make in GitHub publishes automatically.

**6.** On the settings screen, leave **Build command** empty. **Publish directory** should be `.` (a single period). **Functions directory** should be `netlify/functions`. (The netlify.toml file sets these for you.) Click **Deploy**.
- *Success looks like:* "Published" within a minute or two, and a temporary address like `something.netlify.app`.
- *If it fails:* open the deploy log. If it mentions functions, recheck step 4's path.

**7. Check the live rates.** Open `your-temporary-address.netlify.app/.netlify/functions/mnd-rates`. You should see text that includes `"live":true` and today's rates.
For more detail, add `?debug=1` to the end of that address. You'll see what the code read around each rate label.
- *If it says `"live":false`:* Mortgage News Daily may have changed its page layout. The calculator still works with rates typed in by hand and clearly labels the example rates as not live. Send me the debug output and I'll fix the reader.

**8. Turn on lead forms.** In Netlify, go to Site configuration, then Forms, and enable form detection. Then go to Deploys and click **Trigger deploy**. Under Forms, then Form notifications, add an email notification so every lead gets sent to you.

---

## Part 3: Connect riggsteamlending.com (GoDaddy)

**9.** In Netlify: Domain management, then **Add a domain**, then type `riggsteamlending.com`.

**10.** In GoDaddy: My Products, then **DNS** for riggsteamlending.com. **Don't change the nameservers.** Email may run on this domain (your Outlook booking page uses an @riggsteamlending.com account). Only edit:
- **A** record, name `@`, value `75.2.60.5` (replace the existing @ A record)
- **CNAME** record, name `www`, value `your-site-name.netlify.app`

Leave every MX and TXT record alone. Double-check the values on Netlify's domain page in case Netlify has changed them.

**11.** Back in Netlify, click **Verify DNS**. Within about an hour the site loads at riggsteamlending.com with the secure lock (https).

---

## Making changes later
- **Small wording fix:** in GitHub, open the page's `index.html`, click the pencil icon, edit, and click **Commit changes**. Netlify republishes in about a minute.
- **Bigger changes:** ask Claude to update the site. You'll get a new dist folder. Upload its contents with **Add file**, then **Upload files** (same names replace the old files), and commit.
- **To confirm a change is live:** go to Netlify, then Deploys. The newest deploy should say "Published".

## Before launch (must do)
- [ ] Arizona Loan Originator license # and CrossCountry's Arizona Mortgage Banker license # (the footer says "ADD BEFORE LAUNCH")
- [ ] CrossCountry marketing/compliance approval, including the buydown calculator and quoting client reviews
- [ ] Confirm Jumbo and Renovation loans are offered
- [ ] Photos in `assets/img/`: `danell-headshot.jpg`, `hero-prescott.jpg`, `og-image.jpg` (1200x630), plus the official logo files from CCM marketing

## After launch
- [ ] Google Search Console: add riggsteamlending.com and submit `/sitemap.xml`
- [ ] Ask CCM if your Google Business Profile website can point to riggsteamlending.com
- [ ] Fix Yelp (wrong address), Zillow (still says NFM), Facebook, LinkedIn and PAAR so name, address and phone match exactly
- [ ] Point Realtors to riggsteamlending.com/buydown-calculator going forward
