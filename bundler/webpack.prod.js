const { merge } = require('webpack-merge')
const commonConfiguration = require('./webpack.common.js')
const { CleanWebpackPlugin } = require('clean-webpack-plugin')

module.exports = merge(
    commonConfiguration,
    {
        mode: 'production',
        // No source maps in the shipped build. Generating them for the three.js
        // bundle is what pushes this over the login node's memory ceiling (the
        // build dies with SIGKILL), and it was shipping ~3 MB of .map files that
        // only ever helped someone reading our minified code.
        devtool: false,
        plugins:
        [
            new CleanWebpackPlugin()
        ]
    }
)
