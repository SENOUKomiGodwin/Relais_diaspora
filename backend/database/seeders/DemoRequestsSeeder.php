<?php

namespace Database\Seeders;

use App\Domains\Requests\Application\AcceptOffer;
use App\Domains\Requests\Application\DeclareStep;
use App\Domains\Requests\Application\GenerateDeliveryCode;
use App\Domains\Requests\Application\ValidateDeliveryCode;
use App\Domains\Requests\Domain\MissionStatus;
use App\Domains\Requests\Domain\RequestStatus;
use App\Models\Offer;
use App\Models\ServiceRequest;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;

/**
 * Données de démonstration J3 (données 100 % fictives) : une demande
 * de chaque type, quelques offres et une demande déjà attribuée avec
 * sa mission. Utilise les comptes de DemoUsersSeeder.
 *
 * Idempotent : les demandes sont repérées par (client_id, title), les
 * offres par la contrainte UNIQUE (request_id, provider_id), et la
 * demande attribuée n'est traitée que si elle n'a pas encore de
 * mission — un second passage (AUTO_SEED_DEMO) ne change rien.
 */
class DemoRequestsSeeder extends Seeder
{
    public function run(): void
    {
        $client = User::where('email', 'client@demo.relais')->sole();
        $provider = User::where('email', 'livreur@demo.relais')->sole();

        // Une demande de chaque type, publiées avec une offre en attente.
        $course = $this->demoRequest($client, [
            'title' => 'Courses marché Samedi',
            'type' => 'course',
            'description' => 'Faire les courses au marché de Be-Kpota et livrer à Akpakpa.',
            'location_public' => 'Cotonou, Akpakpa',
            'address_private' => 'Rue des Manguiers, Akpakpa, Cotonou',
            'budget_max_xof' => 25000,
            'details' => [
                'pickup_place' => 'Marché de Be-Kpota',
                'delivery_place' => 'Akpakpa, Cotonou',
                'store_hint' => 'Marché',
            ],
            'items' => [
                ['label' => 'Riz 25kg', 'quantity' => 1, 'unit_price_max_xof' => 15000],
                ['label' => 'Huile 5L', 'quantity' => 2, 'unit_price_max_xof' => 5000],
            ],
        ]);
        $this->demoOffer($course, $provider, 18000, 3, 'Je passe par Be-Kpota samedi matin.');

        $service = $this->demoRequest($client, [
            'title' => 'Ménage appartement Cocotiers',
            'type' => 'service',
            'description' => 'Ménage complet d\'un appartement de 3 pièces.',
            'location_public' => 'Cotonou, Cocotiers',
            'address_private' => 'Immeuble Les Cocotiers, 2e étage',
            'budget_max_xof' => 20000,
            'details' => ['category' => 'ménage'],
        ]);
        $this->demoOffer($service, $provider, 15000, 48, null);

        $house = $this->demoRequest($client, [
            'title' => 'Gardiennage villa début janvier',
            'type' => 'maison',
            'description' => 'Surveiller une villa vide pendant mon absence.',
            'location_public' => 'Cotonou, Haie Vive',
            'address_private' => 'Villa Kpalimé, rueprincipale 12',
            'budget_max_xof' => 60000,
            'details' => [
                'period_start' => '2027-01-05T08:00:00Z',
                'period_end' => '2027-01-20T18:00:00Z',
                'checks' => ['arrosage', 'sortir les poubelles', 'ouvrir aux visiteurs'],
            ],
        ]);
        $this->demoOffer($house, $provider, 45000, 24 * 15, 'Disponible pour le gardiennage.');

        $construction = $this->demoRequest($client, [
            'title' => 'Suivi construction garage',
            'type' => 'construction',
            'description' => 'Suivre l\'avancement du garage mitoyen tous les lundis.',
            'location_public' => 'Cotonou, Akpakpa',
            'budget_max_xof' => 100000,
            'details' => [
                'work_type' => 'gros œuvre',
                'quote_required' => true,
                'milestones' => [
                    ['label' => 'Fondations', 'amount_xof' => 40000],
                    ['label' => 'Dalle', 'amount_xof' => 60000],
                ],
            ],
        ]);
        $this->demoOffer($construction, $provider, 80000, 24 * 7, null);

        // Demande déjà attribuée : sert de fil conducteur au front
        // (mission + première étape visibles immédiatement).
        $assigned = $this->demoRequest($client, [
            'title' => 'Courses pharmacie urgente',
            'type' => 'course',
            'description' => 'Rapporter des médicaments à la pharmacie du centre.',
            'location_public' => 'Cotonou, Centre-ville',
            'budget_max_xof' => 10000,
            'details' => [
                'pickup_place' => 'Pharmacie du Centre',
                'delivery_place' => 'Hôpital CNHU, Cotonou',
            ],
            'items' => [
                ['label' => 'Ordonnance pharmacie', 'quantity' => 1],
            ],
        ]);

        $offer = $this->demoOffer($assigned, $provider, 5000, 2, 'Je suis disponible en 2 h.');

        // L'attribution passe par le vrai cas d'usage : mêmes règles
        // (transaction, verrou, mission + première étape) qu'en prod.
        // Garde-fous idempotence : demande publiée, offre encore en
        // attente, pas encore de mission.
        if ($assigned->status === RequestStatus::Publiee
            && $offer->status->value === 'en_attente'
            && ! $assigned->mission()->exists()) {
            app(AcceptOffer::class)->handle($assigned->fresh(), $offer, $client);
        }

        // --- J4 : missions à différents stades du suivi -------------
        // Chaque mission passe par les VRAIS cas d'usage (mêmes
        // règles, mêmes transactions) ; garde-fou : on ne touche à
        // rien si la mission existe déjà (idempotent).

        // Mission en_cours : une étape déclarée par l'intervenant.
        // Titres distincts des demandes J3 : firstOrCreate repère
        // par (client_id, title), un doublon détournerait la
        // demande J3 existante.
        $inProgress = $this->demoRequest($client, [
            'title' => 'Courses urgentistes en cours',
            'type' => 'course',
            'description' => 'Rapporter des médicaments à la pharmacie du centre.',
            'location_public' => 'Cotonou, Centre-ville',
            'budget_max_xof' => 10000,
            'details' => [
                'pickup_place' => 'Pharmacie du Centre',
                'delivery_place' => 'Hôpital CNHU, Cotonou',
            ],
            'items' => [
                ['label' => 'Ordonnance pharmacie', 'quantity' => 1],
            ],
        ]);

        // Mission en_route : preuve déposée + livraison en cours.
        $onTheWay = $this->demoRequest($client, [
            'title' => 'Ménage villa en livraison',
            'type' => 'service',
            'description' => 'Ménage complet d\'un appartement de 3 pièces.',
            'location_public' => 'Cotonou, Cocotiers',
            'address_private' => 'Immeuble Les Cocotiers, 2e étage',
            'budget_max_xof' => 20000,
            'details' => ['category' => 'ménage'],
        ]);

        // Mission livree : code de remise validé, delivered_at posé.
        $delivered = $this->demoRequest($client, [
            'title' => 'Courses déjà livrées',
            'type' => 'course',
            'description' => 'Faire les courses au marché de Be-Kpota et livrer à Akpakpa.',
            'location_public' => 'Cotonou, Akpakpa',
            'address_private' => 'Rue des Manguiers, Akpakpa, Cotonou',
            'budget_max_xof' => 25000,
            'details' => [
                'pickup_place' => 'Marché de Be-Kpota',
                'delivery_place' => 'Akpakpa, Cotonou',
                'store_hint' => 'Marché',
            ],
            'items' => [
                ['label' => 'Riz 25kg', 'quantity' => 1, 'unit_price_max_xof' => 15000],
            ],
        ]);

        $this->demoOffer($inProgress, $provider, 5000, 2, 'Courses en cours.');
        $this->demoOffer($onTheWay, $provider, 15000, 48, null);
        $this->demoOffer($delivered, $provider, 18000, 3, null);

        $this->demoMissionJourney($inProgress, $client, $provider, [
            MissionStatus::EnCours,
        ]);

        $this->demoMissionJourney($onTheWay, $client, $provider, [
            MissionStatus::EnCours,
            MissionStatus::PreuveDeposee,
            MissionStatus::EnRoute,
        ], withProof: true);

        $this->demoMissionJourney($delivered, $client, $provider, [
            MissionStatus::EnCours,
            MissionStatus::PreuveDeposee,
            MissionStatus::EnRoute,
        ], withProof: true, deliver: true);
    }

    /**
     * Fait avancer une demande attribuée le long des étapes J4 via
     * les vrais cas d'usage. Ne fait rien si la mission existe déjà.
     *
     * @param  list<MissionStatus>  $steps
     */
    private function demoMissionJourney(
        ServiceRequest $request,
        User $client,
        User $provider,
        array $steps,
        bool $withProof = false,
        bool $deliver = false,
    ): void {
        if ($request->mission()->exists()) {
            return;
        }

        $offer = $request->offers()->where('provider_id', $provider->id)->first();
        if ($offer === null) {
            return;
        }

        $mission = app(AcceptOffer::class)->handle($request->fresh(), $offer, $client);
        $declare = app(DeclareStep::class);

        foreach ($steps as $status) {
            $uploads = ($withProof && $status === MissionStatus::PreuveDeposee)
                ? [$this->demoProofUpload()]
                : [];
            $declare->handle($mission, $provider, $status, null, $uploads);
        }

        if ($deliver) {
            $code = app(GenerateDeliveryCode::class)->handle($mission, $client);
            app(ValidateDeliveryCode::class)->handle($mission, $provider, $code);
        }
    }

    /**
     * Petite image JPEG générée (64×64, aucune donnée réelle) pour
     * les preuves de démonstration — UploadFile en mode test.
     */
    private function demoProofUpload(): UploadedFile
    {
        $path = (string) tempnam(sys_get_temp_dir(), 'preuve-');

        $image = imagecreatetruecolor(64, 64);
        imagefill($image, 0, 0, imagecolorallocate($image, 180, 200, 220));
        imagejpeg($image, $path, 90);
        imagedestroy($image);

        return new UploadedFile($path, 'preuve-demo.jpg', 'image/jpeg', null, true);
    }

    /**
     * Crée la demande si elle n'existe pas pour ce client (repère :
     * client_id + title). Ne touche pas à une demande existante.
     *
     * @param  array<string, mixed>  $attributes
     */
    private function demoRequest(User $client, array $attributes): ServiceRequest
    {
        $request = ServiceRequest::firstOrCreate(
            ['client_id' => $client->id, 'title' => $attributes['title']],
            [
                'type' => $attributes['type'],
                'description' => $attributes['description'],
                'location_public' => $attributes['location_public'],
                'address_private' => $attributes['address_private'] ?? null,
                'budget_max_xof' => $attributes['budget_max_xof'] ?? null,
                'details' => $attributes['details'],
                'status' => RequestStatus::Publiee->value,
            ],
        );

        // Les articles ne sont créés qu'à la première insertion :
        // sans ce garde-fou, un second passage du seeder
        // dupliquerait les lignes request_items.
        if ($request->wasRecentlyCreated) {
            foreach ($attributes['items'] ?? [] as $item) {
                $request->items()->create([
                    'label' => $item['label'],
                    'quantity' => $item['quantity'],
                    'unit_price_max_xof' => $item['unit_price_max_xof'] ?? null,
                ]);
            }
        }

        return $request;
    }

    /** Crée l'offre si l'intervenant n'en a pas déjà une sur la demande. */
    private function demoOffer(ServiceRequest $request, User $provider, int $price, int $delay, ?string $message): Offer
    {
        return Offer::firstOrCreate(
            ['request_id' => $request->id, 'provider_id' => $provider->id],
            [
                'price_xof' => $price,
                'delay_hours' => $delay,
                'message' => $message,
                'status' => 'en_attente',
            ],
        );
    }
}
