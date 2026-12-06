<template>
  <ElfAlert variant="info">
    <ElfAlertTitle>Yapay zekâ özellikleri kapalı</ElfAlertTitle>
    <ElfAlertDescription>
      Sunucunun ortamında <code>ANTHROPIC_API_KEY</code> ayarlı değil. <code>site/.env</code> dosyasına anahtarını yaz ve sunucuyu yeniden başlat.
      İstersen <code>EDO_CLAUDE_MODEL</code> ile modeli de seçebilirsin. Quiz, tekrar ve okuma çalışmaya devam eder; açık uçlu sorularda kendi kendini notlarsın.
    </ElfAlertDescription>
  </ElfAlert>
</template>
