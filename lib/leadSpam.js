export function leadSpamScore(body={}){
  let score=0;
  const name=String(body.full_name||'').trim();
  const email=String(body.email||'').trim().toLowerCase();
  const details=String(body.project_details||'').trim();
  const company=String(body.artist_or_company||'').trim();
  const [local='',domain='']=email.split('@');

  // This sender explicitly advertises bulk contact-form spam. Match the domain
  // boundary so unrelated addresses such as notcoldmy.com remain unaffected.
  if(domain==='coldmy.com'||domain.endsWith('.coldmy.com'))score+=5;

  // Require an offered contact-form delivery service and a sales invitation.
  // Marketing, campaign sizes and links alone are normal in recording briefs.
  const text=details.normalize('NFKC').toLowerCase().replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/[\u2018\u2019]/g,"'").replace(/[-\u2010-\u2015]/g,' ').replace(/\s+/g,' ');
  const formDelivery=/\b(?:through|via|using)\s+(?:(?:the|your|their|our)\s+){0,2}(?:contact|website)\s+forms?\b/.test(text);
  const offeredService=/\b(?:we|i)\s+(?:(?:can|will|would)\s+)?(?:send|submit|deliver)\b/.test(text);
  const salesContext=/\b(?:offers?|campaigns?|target\s+(?:customers?|companies)|lead\s+generation)\b/.test(text);
  const invitation=/\b(?:for\s+you\s+(?:for\s+)?free|free\s+trial|want\s+(?:me|us)\s+to|your\s+offer)\b/.test(text);
  if(formDelivery&&offeredService&&salesContext&&invitation)score+=5;

  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))score+=5;
  if(local.includes('..')||local.split('.').length>=6)score+=4;
  if(domain.includes('..')||domain.split('.').length>=5)score+=3;

  const upper=(name.match(/[A-Z]/g)||[]).length,lower=(name.match(/[a-z]/g)||[]).length;
  if(name.length>=14&&!/\s/.test(name)&&upper>=3&&lower>=5)score+=3;
  if(/^[A-Za-z0-9]{18,}$/.test(name)&&!/[aeiou]{2}/i.test(name))score+=2;
  if(company.length>=16&&!/\s/.test(company)&&(/[A-Z]/.test(company)&&/[a-z]/.test(company)))score+=1;

  if(/^\d{7,}$/.test(details))score+=2;
  if(details&&details.length<4)score+=1;
  if(/(?:https?:\/\/|www\.)/i.test(details)&&(details.match(/https?:\/\//gi)||[]).length>=3)score+=3;
  return score;
}

export function looksLikeObviousSpam(body={}){return leadSpamScore(body)>=4}
