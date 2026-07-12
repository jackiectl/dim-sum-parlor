const { merge } = require('webpack-merge')
const commonConfiguration = require('./webpack.common.js')
const { CleanWebpackPlugin } = require('clean-webpack-plugin')

module.exports = merge(
    commonConfiguration,
    {
        mode: 'production',
        // No source maps in the shipped build: generating them for the three.js
        // bundle is what kept getting this build SIGKILLed on the login node, and
        // they shipped ~3 MB of .map files that only help someone reading our own
        // minified code.
        devtool: false,
        plugins:
        [
            new CleanWebpackPlugin()
        ]
    }
)
