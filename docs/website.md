# Unified-DNS website

The static website is built for the GitHub Pages project path `/Unified-DNS/`. Its source is in [website/](../website/). The build copies the existing brand assets, license, profile configuration, and source registry into the Pages artifact. It needs Node.js 24 and has no site dependencies.

## Configure GitHub Pages

1. In the repository, open **Settings → Pages** and choose **GitHub Actions** under **Build and deployment → Source**.
2. Keep the **github-pages** environment restricted to deployments from `main` if configuring environment protection rules.
3. After the workflow is on `main`, open **Actions → Website → Run workflow**, select `main`, and run it. Relevant pushes to `main` also deploy automatically.
4. Verify that the deployment job succeeded, then open the environment URL shown in the job. The expected address is [https://westridaz.github.io/Unified-DNS/](https://westridaz.github.io/Unified-DNS/). Check both the page and its published statistics.

**Website** deploys the dashboard to GitHub Pages. **Production** publishes the blocklists and their metadata. Website deployments occur on website, brand, or packaged configuration changes. The browser requests the public `statistics.json` and `lists/metadata.json` directly from the `production` branch, so subsequent blocklist releases appear without a website rebuild. The site checks the reports describe the same snapshot and retains subscription links when release data is unavailable.

## Test the project path locally

From the repository root, stage the site one directory below a temporary server root.

```sh
preview_root=$(mktemp -d)
node website/build.mjs "$preview_root/Unified-DNS"
python3 -m http.server 8080 --bind 127.0.0.1 --directory "$preview_root"
```

Open `http://127.0.0.1:8080/Unified-DNS/`. Test theme changes, copying a subscription URL, and downloading a list. Block either production JSON request in browser developer tools to exercise the unavailable state. Configuration, styles, and images should still resolve below `/Unified-DNS/`.
