const path = require("path");
const webpack = require("webpack");
const HTMLPlugin = require("html-webpack-plugin");
const CopyPlugin = require("copy-webpack-plugin");

// Reads .env if present; a real environment variable always wins, so CI can
// pass the key without a file. Not a secret store — see .env.example.
require("dotenv").config({ quiet: true });

const amplitudeKey = process.env.AMPLITUDE_API_KEY || "";
// Without the key, DefinePlugin inlines "" and minification strips the whole
// tracking call — silently. Loud enough to notice before shipping a release.
if (!amplitudeKey) {
    console.warn(
        "\n  ⚠  AMPLITUDE_API_KEY is not set — building with analytics disabled.\n" +
            "     Set it in .env (see .env.example) before building a release.\n"
    );
}

module.exports = {
    entry: {
        index: "./src/index.tsx",
        background: "./src/background.ts",
    },
    mode: "production",
    module: {
        rules: [
            {
                test: /\.tsx?$/,
                use: [
                    {
                        loader: "ts-loader",
                        options: {
                            compilerOptions: { noEmit: false },
                        },
                    },
                ],
                exclude: /node_modules/,
            },
            {
                exclude: /node_modules/,
                test: /\.css$/i,
                use: ["style-loader", "css-loader"],
            },
        ],
    },
    plugins: [
        new webpack.DefinePlugin({
            "process.env.AMPLITUDE_API_KEY": JSON.stringify(amplitudeKey),
            "process.env.NODE_ENV": JSON.stringify(
                process.env.NODE_ENV || "production"
            ),
        }),
        new CopyPlugin({
            patterns: [
                { from: "manifest.json", to: "manifest.json" },
                { from: "public/icon-16.png", to: "icon-16.png" },
                { from: "public/icon-32.png", to: "icon-32.png" },
                { from: "public/icon-48.png", to: "icon-48.png" },
                { from: "public/icon-128.png", to: "icon-128.png" },
            ],
        }),
        ...getHtmlPlugins(["index"]),
    ],
    resolve: {
        extensions: [".tsx", ".ts", ".js"],
    },
    output: {
        path: path.join(__dirname, "dist"),
        filename: "[name].js",
        // Wipe dist/ each build: without this, a file that stops being emitted
        // (a renamed icon, say) lingers and gets swept into the release zip.
        clean: true,
    },
};

function getHtmlPlugins(chunks) {
    return chunks.map(
        (chunk) =>
            new HTMLPlugin({
                title: "Tab Customizer",
                filename: `${chunk}.html`,
                chunks: [chunk],
            })
    );
}
