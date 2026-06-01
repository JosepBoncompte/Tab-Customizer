import * as amplitude from '@amplitude/analytics-browser';

// The API key is injected at build time via webpack's DefinePlugin
// (AMPLITUDE_API_KEY). When it's absent — e.g. cloning the repo without a
// key — tracking is simply disabled instead of breaking the build.
const key = process.env.AMPLITUDE_API_KEY;

if (key) {
    amplitude.init(key, { defaultTracking: true });
}

export default amplitude;
