import path from "path";
import HtmlWebpackPlugin from "html-webpack-plugin";
import HtmlWebpackPartialsPlugin from "html-webpack-partials-plugin";
import CopyWebpackPlugin from "copy-webpack-plugin";
import MiniCssExtractPlugin from "mini-css-extract-plugin";

const __dirname = import.meta.dirname;

export default {
  entry: {
    index: ["./src/index.js"],
    "wip/index": ["./src/wip/index.js"],
    "dev-journal/index": ["./src/dev-journal/index.js"],
    "art-of-living/index": ["./src/art-of-living/index.js"],
    "partials/navbar": ["./src/partials/navbar/navbar.js"],
  },
  output: {
    path: path.join(__dirname, "dist"),
    // the hash changes with a file's contents, so browsers never reuse an outdated script or style
    filename: "js/[name].[contenthash:8].js",
    clean: true,
  },
  module: {
    rules: [
      {
        test: /\.css$/i,
        use: [MiniCssExtractPlugin.loader, "css-loader"],
      },
      // don't hash the fonts
      {
        test: /\.woff2$/,
        type: 'asset/resource',
        generator: {
          filename: 'public/fonts/[name][ext]'
        }
      }
    ],
  },
  plugins: [
    new MiniCssExtractPlugin({
      filename: "css/[name].[contenthash:8].css",
    }),
    new HtmlWebpackPlugin({
      template: "./src/index.html",
      filename: "index.html",
      chunks: ["partials/navbar", "index"],
    }),
    new HtmlWebpackPlugin({
      template: "./src/wip/index.html",
      filename: "wip/index.html",
      chunks: ["partials/navbar", "wip/index"],
    }),
    new HtmlWebpackPlugin({
      template: "./src/dev-journal/index.html",
      filename: "dev-journal/index.html",
      chunks: ["partials/navbar", "dev-journal/index"],
    }),
    new HtmlWebpackPlugin({
      template: "./src/art-of-living/index.html",
      filename: "art-of-living/index.html",
      chunks: ["partials/navbar", "art-of-living/index"],
    }),
    new HtmlWebpackPartialsPlugin([
      {
        path: path.join(__dirname, './src/partials/navbar/navbar.html'),
        location: 'body',
        priority: 'high',
        template_filename: ['index.html', 'wip/index.html', 'dev-journal/index.html', 'art-of-living/index.html']
      }
    ]),
    new CopyWebpackPlugin({
      patterns: [
        { from: "public/fontawesome", to: "public/fontawesome" },
        { from: "public/images", to: "public/images" },
        { from: "928f1b0cf71c45f9b26a844d34ad2116.txt", to: "928f1b0cf71c45f9b26a844d34ad2116.txt" },
        { from: "google605c594dd88a86b5.html", to: "google605c594dd88a86b5.html" },
        { from: "robots.txt", to: "robots.txt" },
      ],
    }),
  ],
};
