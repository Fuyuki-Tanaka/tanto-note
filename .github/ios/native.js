// The exported file lives only for the duration of the iOS share sheet.
async function shareBackup(json) {
  const {Filesystem, Share} = window.Capacitor.Plugins
  const file = {directory: 'CACHE', path: 'tanto-' + Date.now() + '.json'}
  try {
    const {uri} = await Filesystem.writeFile({...file, data: json, encoding: 'utf8'})
    await Share.share({title:'短答ノートのバックアップ', files:[uri]})
  } catch (error) {
    if (!/cancel/i.test(error.message || '')) alert('書き出せませんでした。空き容量を確認して、もう一度お試しください。')
  } finally {
    await Filesystem.deleteFile(file).catch(() => {})
  }
}
