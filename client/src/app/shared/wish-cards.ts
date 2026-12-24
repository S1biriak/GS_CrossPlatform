import { Component, Input } from '@angular/core';
import { Wish } from '../core/models';
import { safeLink } from '../core/validation';
import { UI } from './ui';
@Component({
  selector: 'app-wish-cards',
  imports: UI,
  template: `<div class="cards compact-cards">
      @for (wish of wishes; track wish.id) {
        <article class="record-card">
          <span class="eyebrow">ИДЕЯ ПОДАРКА</span>
          <h3>
            <a [routerLink]="['/wishes', wish.id]">{{ wish.title }}</a>
          </h3>
          <p class="description">{{ wish.description || 'Без описания' }}</p>
          <p class="price">{{ wish.estimatedPrice | money }}</p>
          @if (link(wish.link); as url) {
            <a class="external-link" [href]="url" target="_blank" rel="noopener noreferrer"
              >Посмотреть подарок ↗</a
            >
          }
        </article>
      }
    </div>
    @if (!wishes.length) {
      <p class="notice">Пожеланий пока нет. Можно выбрать подарок самостоятельно.</p>
    }`,
})
export class WishCards {
  @Input() wishes: Wish[] = [];
  readonly link = safeLink;
}
