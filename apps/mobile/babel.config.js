module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // react-native-worklets/plugin MUST be the last plugin in the list.
    // Required by react-native-reanimated v4+.
    plugins: ['react-native-worklets/plugin'],
  };
};
