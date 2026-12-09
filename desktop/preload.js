const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('storyverseDesktop', {
  isDesktop: true,
  platform: process.platform,
});
