import Button from "./Button";
import HeroContacts from "./HeroContacts";

export default function StudioActions() {
  return (
    <div className="studio-actions">
      <Button href="#photo-estimate" aria-haspopup="dialog">Расчёт по фото</Button>
      <HeroContacts />
    </div>
  );
}
