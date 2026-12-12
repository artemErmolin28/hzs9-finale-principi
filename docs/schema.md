# Šema baze — Mentorstvo 2.0

Šema prati funkcije sa početne strane (`front/index.html`):

| Funkcija na frontu | Tabele |
|---|---|
| Osam oblasti talenata | `categories` |
| Skill & Vibe profil (anketa: oblasti, nivo, stil) | `user_skills`, `vibe_profiles` |
| Dva moda (Učenik / Mentor) | `users.active_mode`, `user_skills.role` |
| Verifikacija znanja mentora | `user_skills.verification_status` |
| Blind Matching (šifra umesto imena) | `users.anon_code`, `mentorships` |
| Obostrano prihvatanje → otključavanje kontakta | `mentorships.student_accepted_at`, `mentor_accepted_at`, `unlocked_at` |
| Dogovor prvog termina | `mentorship_sessions` |
| Signali (gde si zapeo) | `signals` |
| AI grupne radionice (4–6 učenika + mentor) | `workshops`, `workshop_participants` |

```mermaid
erDiagram
    users ||--o{ user_skills : ima
    users ||--o| vibe_profiles : ima
    categories ||--o{ user_skills : ""
    users ||--o{ signals : "šalje (učenik)"
    categories ||--o{ signals : ""
    users ||--o{ mentorships : "učenik / mentor"
    signals |o--o| mentorships : "može da pokrene"
    mentorships ||--o{ mentorship_sessions : termini
    users ||--o{ workshops : "vodi (mentor)"
    categories ||--o{ workshops : ""
    workshops ||--o{ workshop_participants : ""
    users ||--o{ workshop_participants : "učestvuje"

    users {
        int id PK
        string email UK "skriveno do otključavanja"
        string password_hash
        string full_name "skriveno"
        string city "skriveno"
        string school "skriveno"
        string contact "skriveno: telefon / Discord..."
        string anon_code UK "javna šifra npr. M-7F3K"
        enum active_mode "student | mentor"
        datetime created_at
    }
    categories {
        int id PK
        string slug UK "programiranje, matematika..."
        string name
        string subtitle
        string icon "lucide ime"
    }
    user_skills {
        int id PK
        int user_id FK
        int category_id FK
        enum role "learn | teach"
        enum level "beginner | intermediate | advanced"
        string topics "npr. Python, algoritmi"
        enum verification_status "none | pending | verified | rejected (samo teach)"
        string verification_note
    }
    vibe_profiles {
        int user_id PK,FK
        enum learning_style "visual | practical | theoretical | conversational"
        enum pace "slow | steady | fast"
        enum energy "calm | balanced | energetic"
        string goals
        string summary "AI sažetak profila"
        datetime updated_at
    }
    signals {
        int id PK
        int student_id FK
        int category_id FK
        string title
        text description
        enum level
        enum status "open | taken | closed | cancelled"
        datetime created_at
    }
    mentorships {
        int id PK
        int student_id FK
        int mentor_id FK
        int category_id FK
        int signal_id FK "nullable"
        enum initiated_by "student | mentor"
        enum status "pending | active | declined | ended"
        float match_score
        datetime student_accepted_at
        datetime mentor_accepted_at
        datetime unlocked_at "kontakt vidljiv od ovog trenutka"
        datetime created_at
    }
    mentorship_sessions {
        int id PK
        int mentorship_id FK
        datetime scheduled_at
        int duration_min
        enum status "proposed | confirmed | done | cancelled"
        string note
    }
    workshops {
        int id PK
        int mentor_id FK
        int category_id FK
        string title
        text description
        enum level
        datetime scheduled_at
        int duration_min
        int min_participants "4"
        int max_participants "6"
        string meeting_url
        enum status "open | full | done | cancelled"
    }
    workshop_participants {
        int workshop_id PK,FK
        int student_id PK,FK
        datetime joined_at
    }
```

## Pravila

- **Anonimnost.** Javni endpointi (`/api/mentors`, tabla signala, radionice) vraćaju samo `anon_code`, veštine i vibe profil. `full_name`, `email`, `city`, `school` i `contact` se vraćaju samo u `GET /api/mentorships/{id}`, i to tek kad je `unlocked_at` postavljen.
- **Otključavanje.** `unlocked_at` i `status = active` se postavljaju kad su i `student_accepted_at` i `mentor_accepted_at` popunjeni. Ko pokrene mentorstvo, njegova strana je odmah prihvaćena.
- **Signal → mentorstvo.** Mentor prihvata signal i tako nastaje `mentorship` sa `initiated_by = mentor`, a signal prelazi u `taken`. Učenik još treba da prihvati.
- **Radionice.** Kapacitet je 4–6. Kad se popuni `max_participants`, status prelazi u `full`.
- **Matching** (`backend/app/matching.py`) je za sada jednostavna heuristika (oblast, razlika u nivou, stil, tempo, energija) sa skorom 0–1. Kasnije može da se zameni AI modelom bez promene šeme.
