# Diagramme de séquence — paiement avec séquestre (J6)

État implémenté par le code (guide-j6.md). Le séquestre est
**simulé** : aucun argent réel ne transite, le PSP est
`psp-simulator/`.

```mermaid
sequenceDiagram
    autonumber
    actor C as Client
    actor P as Intervenant
    participant API as API Laravel
    participant SM as PaymentStateMachine
    participant PSP as psp-simulator
    participant BO as Back-office

    C->>API: POST /payments (Idempotency-Key)
    API->>API: clé vue ? → 200 même paiement
    API->>API: mission payable ? un seul actif ?
    API->>SM: initie → attente_fonds
    API->>PSP: POST /payments {payment_id, amount_xof}
    PSP-->>API: 202 + psp_reference
    Note over API: amount = prix offre retenue (serveur)

    PSP->>API: webhook funds_received (HMAC)
    API->>API: signature + timestamp ±5 min, event_id unique
    API->>SM: attente_fonds → sequestre
    API->>API: ledger debit client / credit escrow

    alt litige depuis sequestre (client)
        C->>API: POST /payments/{id}/dispute {reason}
        API->>API: ContactGuard (masque, journalise)
        API->>SM: sequestre → litige
    end

    C->>API: POST /payments/{id}/otp puis /confirm {otp}
    API->>API: OTP release (client, mission livree)
    API->>SM: sequestre → versement_envoye
    API->>PSP: POST /payout {payment_id, payout_reference}
    PSP-->>API: 202

    PSP->>API: webhook payout_sent (HMAC)
    API->>SM: versement_envoye → attente_confirmation
    API->>API: confirmation_deadline_at = now + dispute.delay_hours

    alt litige depuis attente_confirmation (client ou intervenant)
        C->>API: POST /payments/{id}/dispute {reason}
        API->>SM: attente_confirmation → litige
    end

    P->>API: POST /payments/{id}/otp puis /confirm {otp}
    API->>API: OTP receipt (intervenant)
    API->>SM: attente_confirmation → cloture
    API->>API: ledger debit escrow / credit provider
    API->>API: mission livree → confirmee (canal payment)
    API-->>C: GET /payments/{id}/receipt → 200

    alt décision du responsable sur litige
        BO->>API: GET /backoffice/disputes
        BO->>API: POST /backoffice/disputes/{id}/decide
        alt release
            API->>SM: litige → cloture (+ payout, mission confirmee)
        else refund
            API->>SM: litige → rembourse (+ refund)
        end
        API->>API: audit_logs (dispute.release|refund)
    end

    Note over API,PSP: tâche horaire : attente_confirmation<br/>au-delà de confirmation_deadline_at<br/>→ alerte back-office (litige)
```

## Points clés

- **`cloture` n'est jamais directe** : double OTP
  (client `release` + intervenant `receipt`) ou décision
  responsable `release` — `PaymentStateMachine` est le seul
  endroit qui l'autorise.
- **Webhook idempotent** : `event_id` unique, rejeu → 200 sans
  effet ; transition impossible → 200 enregistré sans changement.
- **Journal équilibré** : chaque mouvement = débit + crédit
  (`funds_received`, `payout`, `refund`), ajout seul.
