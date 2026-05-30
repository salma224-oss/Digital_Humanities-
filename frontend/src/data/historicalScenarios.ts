/**
 * Historical Demo Scenarios
 * Three rich academic texts covering different periods and geographies.
 * Used for professor playtests and system demonstrations.
 */

export interface HistoricalScenario {
  id: string
  title: string
  period: string
  region: string
  language: 'fr' | 'en'
  difficulty: 'basic' | 'intermediate' | 'advanced'
  tags: string[]
  description: string
  text: string
  expectedEntities: { PER: number; LOC: number; ORG: number; EVT: number; DATE: number }
}

export const HISTORICAL_SCENARIOS: HistoricalScenario[] = [
  {
    id: 'bataille-poitiers-732',
    title: 'La Bataille de Poitiers (732)',
    period: 'Moyen Âge — VIIIe siècle',
    region: 'Europe occidentale',
    language: 'fr',
    difficulty: 'intermediate',
    tags: ['médiéval', 'militaire', 'religions', 'Europe'],
    description: 'Affrontement entre les Francs et le califat omeyyade, considéré comme un tournant de l\'histoire médiévale.',
    expectedEntities: { PER: 4, LOC: 5, ORG: 3, EVT: 2, DATE: 3 },
    text: `En octobre 732, une armée franque commandée par Charles Martel affronta les forces musulmanes du gouverneur Abd el-Rahman al-Ghafiqi entre les villes de Poitiers et de Tours, en Gaule. Cette bataille décisive mit fin à l'expansion de l'Empire omeyyade en Europe occidentale. Charles Martel, duc et prince des Francs, disposait d'une infanterie disciplinée solidement retranchée sur les hauteurs. Abd el-Rahman, gouverneur d'Hispanie et commandant de l'armée omeyyade, dirigeait une cavalerie rapide venue de Cordoue via les Pyrénées.

La victoire des Francs à Poitiers consolida durablement le pouvoir carolingien en Gaule. Eudes d'Aquitaine, ancien rival de Charles Martel, s'allia à lui contre l'envahisseur venu du califat de Damas. Le chroniqueur arabe Ibn Abd al-Hakam rapporta la mort d'Abd el-Rahman dans les combats, en 732.

Cette confrontation entre le royaume franc et le califat omeyyade est considérée par les historiens comme l'un des tournants majeurs de l'histoire médiévale européenne. Charles Martel reçut le surnom de « Marteau » après cette victoire. La bataille consolida également la domination franque sur l'Église de Rome et préfigura l'avènement de l'Empire carolingien sous Charlemagne en 800.`,
  },

  {
    id: 'empire-ottoman-soliman',
    title: 'L\'Empire Ottoman de Soliman le Magnifique',
    period: 'Renaissance — XVIe siècle',
    region: 'Méditerranée & Proche-Orient',
    language: 'fr',
    difficulty: 'advanced',
    tags: ['empire', 'diplomatie', 'Méditerranée', 'Islam', 'Renaissance'],
    description: 'Apogée de l\'Empire ottoman sous Soliman Ier, expansion militaire et rayonnement diplomatique à l\'échelle eurasiatique.',
    expectedEntities: { PER: 6, LOC: 8, ORG: 4, EVT: 5, DATE: 6 },
    text: `Soliman Ier, surnommé le Magnifique par les Européens et le Législateur par ses sujets ottomans, régna sur l'Empire ottoman de 1520 à 1566 depuis Constantinople. Héritier d'un empire déjà puissant, il en fit la première puissance mondiale de son époque.

En 1521, ses armées conquirent Belgrade, ouvrant la route vers l'Europe centrale. L'année suivante, en 1522, les Chevaliers hospitaliers de Rhodes durent capituler face à l'assaut ottoman après un siège de cinq mois. La bataille de Mohács, en août 1526, vit la mort du roi Louis II de Hongrie face aux janissaires de Soliman — la Hongrie tomba sous domination ottomane.

Ibrahim Pacha, grand vizir et ami de jeunesse du sultan, conduisit les campagnes victorieuses en Perse contre les Séfévides et en Égypte contre les Mamelouks. L'amiral Barberousse, ou Khayr ad-Din, commanda la flotte ottomane en Méditerranée, remportant la victoire de Prévéza en 1538 contre la flotte de Charles Quint.

L'Empire ottoman étendit son contrôle de Bagdad à Alger, dominant la Méditerranée orientale et les routes commerciales vers les Indes. Soliman institua le Code des lois ou Kanun, réformant la justice et l'administration de l'Empire. La Sublime Porte entretenait une alliance diplomatique avec François Ier de France contre les Habsbourg. Roxelane, épouse favorite de Soliman, influença durablement la politique de la cour ottomane de Constantinople.`,
  },

  {
    id: 'napoleon-revolution-1789-1815',
    title: 'La Révolution française et Napoléon Bonaparte',
    period: 'Époque moderne — XVIIIe-XIXe siècle',
    region: 'Europe',
    language: 'fr',
    difficulty: 'advanced',
    tags: ['révolution', 'empire', 'guerres napoléoniennes', 'Europe', 'diplomatie'],
    description: 'De la prise de la Bastille à Waterloo : la Révolution française et les guerres napoléoniennes qui reconfigurent l\'Europe.',
    expectedEntities: { PER: 8, LOC: 9, ORG: 5, EVT: 7, DATE: 7 },
    text: `La Révolution française débuta en 1789 avec la prise de la Bastille à Paris le 14 juillet. L'Assemblée nationale constituante proclama la Déclaration des Droits de l'Homme et du Citoyen en août 1789. Le roi Louis XVI fut guillotiné place de la Révolution à Paris en janvier 1793, marquant la fin de la monarchie absolue en France.

Le Comité de Salut public, dirigé par Maximilien de Robespierre, instaura la Terreur à Paris et dans toute la France de 1793 à 1794. Les armées de la République repoussèrent les coalitions austro-prussiennes à Valmy en 1792 et à Fleurus en 1794.

Napoléon Bonaparte, général corse et héros de la campagne d'Italie et d'Égypte, renversa le Directoire lors du coup d'État du 18 Brumaire en novembre 1799. Sacré Empereur des Français par le pape Pie VII à la cathédrale Notre-Dame de Paris en décembre 1804, il domina l'Europe pendant une décennie. Le maréchal Davout, le maréchal Ney et le maréchal Soult commandaient les corps d'armée de la Grande Armée.

La bataille d'Austerlitz en décembre 1805 opposa Napoléon aux armées de l'Autriche et de la Russie du tsar Alexandre Ier — une victoire décisive. La bataille de Trafalgar la même année vit la défaite de la flotte franco-espagnole face à l'amiral Nelson au large de Cadix.

La campagne de Russie en 1812 marqua le début du déclin de l'Empire. Wellington, commandant les forces britanniques et espagnoles dans la péninsule Ibérique, remporta la bataille de Salamanque en 1812. La coalition de Wellington, de Blücher et des armées prussiennes écrasa définitivement Napoléon à Waterloo en Belgique le 18 juin 1815. Le Congrès de Vienne, réuni en 1814-1815, redessina la carte de l'Europe après la chute de l'Empire napoléonien.`,
  },
]
