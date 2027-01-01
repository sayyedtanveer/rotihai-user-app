const { AndroidConfig, XML, withFinalizedMod } = require('@expo/config-plugins');

module.exports = config => withFinalizedMod(config, ['android', async mod => {
  // Expo generates the launch theme during prebuild. Edit the final resource.
  const path = await AndroidConfig.Styles.getProjectStylesXMLPathAsync(mod.modRequest.projectRoot);
  const xml = await XML.readXMLAsync({ path });
  const launchTheme = xml.resources.style.find(style => style.$.name === 'Theme.App.SplashScreen');
  if (!launchTheme) {
    throw new Error('The Android launch theme is missing.');
  }

  const name = 'android:windowSplashScreenAnimatedIcon';
  launchTheme.item = [
    ...(launchTheme.item ?? []).filter(item => item.$.name !== name),
    { $: { name }, _: '@android:color/transparent' },
  ];
  await XML.writeXMLAsync({ path, xml });
  return mod;
}]);
