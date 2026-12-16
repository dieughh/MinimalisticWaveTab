// Global CSS is explicitly scoped to the active Wave page in src/style.css.
const addonConfig = {
    id: '496f02ef-8227-45d4-9e92-06048c8e4322',
    name: 'Minimalistic Wave Tab',
    description: 'Минималистичный вид новой вкладки «Моя волна».',
    version: '2.0.2',
    author: 'dieugh',
    image: 'logo.png',
    banner: 'banner.png',
    libraryLogo: 'logo.png',
    tags: [],
    dependencies: [],
    allowedUrls: ['https://lrclib.net/*'],
    supportedVersions: ['^5.97.3'],
    directoryName: '496f02ef-8227-45d4-9e92-06048c8e4322',
    cssScope: 'global',
    requirements: {
        minHostApi: 1,
        capabilities: ['lifecycle-v1', 'async-start-v1', 'net-per-addon-v1', 'resource-read-v1'],
    },
}

export default addonConfig
