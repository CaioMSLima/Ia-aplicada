# Guia planejado — aprendizado natural

Status: aprendizado natural e consolidação implementados; esquecimento por ferramenta permanece pendente.

1. Inicie o servidor em modo LLM conforme o README.
2. Envie ao `/chat`:

```powershell
$primeira = Invoke-RestMethod -Uri "http://127.0.0.1:3000/chat" -Method Post -ContentType "application/json" -Body (@{
  userId = "caio"
  message = "Prefiro os alertas críticos primeiro"
} | ConvertTo-Json)
```

3. Após a consistência eventual, abra outra conversa:

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:3000/chat" -Method Post -ContentType "application/json" -Body (@{
  userId = "caio"
  message = "Como você deve apresentar os alertas para mim?"
} | ConvertTo-Json)
```

Não haverá comando de memória nem endpoint `/memories`. O modo local continuará sem aprendizado automático. A validação automatizada usará refletor e embeddings fakes; não dependerá de sleeps, rede ou cobrança do provedor.

Cada usuário manterá no máximo 10 memórias. Uma 11ª preferência só será incorporada quando puder ser consolidada com fatos relacionados; fatos distintos não serão apagados apenas para abrir espaço.
