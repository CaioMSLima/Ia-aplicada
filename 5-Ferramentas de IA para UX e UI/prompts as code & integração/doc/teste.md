# Teste Mermaid

```mermaid
graph TD
    A[Inicio] --> B[Selecionar contato]
    B --> C{Valor valido?}
    C -->|Sim| D[Confirmar Pix]
    C -->|Nao| E[Mostrar erro]
    D --> F[Comprovante]
```