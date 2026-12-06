<template>
  <ElfAlert variant="info">
    <ElfAlertTitle>AI features are off</ElfAlertTitle>
    <ElfAlertDescription>
      <code>ANTHROPIC_API_KEY</code> is not set on the server. Add your key to <code>site/.env</code> and restart the server.
      You can also pick the model with <code>EDO_CLAUDE_MODEL</code>. Reading, quizzes and review keep working; you grade open-ended answers yourself.
    </ElfAlertDescription>
  </ElfAlert>
</template>
