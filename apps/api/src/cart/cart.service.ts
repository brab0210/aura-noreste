import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Cart } from './entities/cart.entity';
import { CartItem } from './entities/cart-item.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { Coupon, DiscountType } from '../promotions/entities/coupon.entity';
import { PromotionsService } from '../promotions/promotions.service';
import { PricingService } from '../promotions/pricing.service';
import type { AddCartItemDto } from './dto/add-cart-item.dto';
import type { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { fromCents, toCents } from '../common/money';

export interface CartTotals {
  subtotal: string;
  discountAmount: string;
  couponCode: string | null;
  total: string;
}

/** Línea lista para mostrar: datos de producto cargados desde el servidor. */
export interface CartLine {
  itemId: string;
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  imageUrl: string | null;
  size: string;
  color: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  stock: number;
  /** true si la cantidad en carrito supera el stock actual */
  stockIssue: boolean;
}

export interface CartResponse {
  cart: Cart;
  lines: CartLine[];
  totals: CartTotals;
}

@Injectable()
export class CartService {
  constructor(
    @InjectRepository(Cart) private readonly cartRepo: Repository<Cart>,
    @InjectRepository(CartItem) private readonly itemRepo: Repository<CartItem>,
    @InjectRepository(ProductVariant)
    private readonly variantRepo: Repository<ProductVariant>,
    @InjectRepository(Coupon) private readonly couponRepo: Repository<Coupon>,
    private readonly promotionsService: PromotionsService,
    private readonly pricing: PricingService,
  ) {}

  // ─── Resolve cart ─────────────────────────────────────────────────────────────

  async getOrCreateCart(
    userId: string | null,
    guestToken: string | null,
  ): Promise<Cart> {
    if (userId) {
      let cart = await this.cartRepo.findOne({ where: { userId } });
      if (!cart) {
        cart = await this.cartRepo.save(
          this.cartRepo.create({ userId, guestToken: null }),
        );
      }
      return cart;
    }

    if (guestToken) {
      let cart = await this.cartRepo.findOne({ where: { guestToken } });
      if (!cart) {
        cart = await this.cartRepo.save(
          this.cartRepo.create({ guestToken, userId: null }),
        );
      }
      return cart;
    }

    throw new BadRequestException(
      'Se requiere usuario autenticado o token de sesión de invitado',
    );
  }

  // ─── Get cart with totals ─────────────────────────────────────────────────────

  async getCart(
    userId: string | null,
    guestToken: string | null,
  ): Promise<CartResponse> {
    const cart = await this.getOrCreateCart(userId, guestToken);
    return this.respond(cart.id);
  }

  // ─── Add item ─────────────────────────────────────────────────────────────────

  async addItem(
    userId: string | null,
    guestToken: string | null,
    dto: AddCartItemDto,
  ): Promise<CartResponse> {
    const cart = await this.getOrCreateCart(userId, guestToken);
    const variant = await this.findVariant(dto.variantId);

    const existing = cart.items?.find((i) => i.variantId === dto.variantId);

    if (existing) {
      const newQty = existing.quantity + dto.quantity;
      if (newQty > variant.stock) {
        throw new BadRequestException(
          `Stock insuficiente. Disponible: ${variant.stock}, en carrito: ${existing.quantity}`,
        );
      }
      existing.quantity = newQty;
      await this.itemRepo.save(existing);
    } else {
      if (dto.quantity > variant.stock) {
        throw new BadRequestException(
          `Stock insuficiente. Disponible: ${variant.stock}`,
        );
      }
      await this.itemRepo.save(
        this.itemRepo.create({
          cartId: cart.id,
          variantId: variant.id,
          quantity: dto.quantity,
          priceSnapshot: await this.unitPrice(variant),
        }),
      );
    }

    return this.respond(cart.id);
  }

  // ─── Update item quantity ─────────────────────────────────────────────────────

  async updateItem(
    userId: string | null,
    guestToken: string | null,
    itemId: string,
    dto: UpdateCartItemDto,
  ): Promise<CartResponse> {
    const cart = await this.getOrCreateCart(userId, guestToken);
    const item = cart.items?.find((i) => i.id === itemId);
    if (!item) throw new NotFoundException('Ítem no encontrado en el carrito');

    const variant = await this.findVariant(item.variantId);
    if (dto.quantity > variant.stock) {
      throw new BadRequestException(
        `Stock insuficiente. Disponible: ${variant.stock}`,
      );
    }

    item.quantity = dto.quantity;
    await this.itemRepo.save(item);
    return this.respond(cart.id);
  }

  // ─── Remove item ──────────────────────────────────────────────────────────────

  async removeItem(
    userId: string | null,
    guestToken: string | null,
    itemId: string,
  ): Promise<CartResponse> {
    const cart = await this.getOrCreateCart(userId, guestToken);
    const item = cart.items?.find((i) => i.id === itemId);
    if (!item) throw new NotFoundException('Ítem no encontrado en el carrito');

    await this.itemRepo.remove(item);
    return this.respond(cart.id);
  }

  // ─── Merge guest cart into user cart (called after login) ────────────────────

  async mergeGuestCart(
    userId: string,
    guestToken: string,
  ): Promise<CartResponse> {
    const guestCart = await this.cartRepo.findOne({ where: { guestToken } });
    if (!guestCart || !guestCart.items?.length) {
      return this.getCart(userId, null);
    }

    const userCart = await this.getOrCreateCart(userId, null);

    for (const guestItem of guestCart.items) {
      const variant = await this.variantRepo.findOne({
        where: { id: guestItem.variantId },
        relations: { product: true },
      });
      if (!variant) continue;

      const existing = userCart.items?.find(
        (i) => i.variantId === guestItem.variantId,
      );
      if (existing) {
        existing.quantity = Math.min(
          existing.quantity + guestItem.quantity,
          variant.stock,
        );
        await this.itemRepo.save(existing);
      } else {
        const qty = Math.min(guestItem.quantity, variant.stock);
        if (qty > 0) {
          await this.itemRepo.save(
            this.itemRepo.create({
              cartId: userCart.id,
              variantId: variant.id,
              quantity: qty,
              priceSnapshot: await this.unitPrice(variant),
            }),
          );
        }
      }
    }

    await this.cartRepo.remove(guestCart);
    return this.respond(userCart.id);
  }

  // ─── Apply / remove coupon ────────────────────────────────────────────────────

  async applyCoupon(
    userId: string | null,
    guestToken: string | null,
    code: string,
  ): Promise<CartResponse> {
    const cart = await this.getOrCreateCart(userId, guestToken);
    const subtotal = this.calcSubtotal(cart);

    // Single source of truth for coupon rules (vigencia, usos, mínimo, por usuario)
    const validated = await this.promotionsService.validateCoupon(
      { code },
      userId,
      subtotal,
    );

    cart.couponCode = validated.code;
    await this.cartRepo.save(cart);
    return this.respond(cart.id);
  }

  async removeCoupon(
    userId: string | null,
    guestToken: string | null,
  ): Promise<CartResponse> {
    const cart = await this.getOrCreateCart(userId, guestToken);
    cart.couponCode = null;
    await this.cartRepo.save(cart);
    return this.respond(cart.id);
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────────

  /** Reloads the cart (with items) and computes totals on the server. */
  private async respond(cartId: string): Promise<CartResponse> {
    const cart = await this.cartRepo.findOneOrFail({ where: { id: cartId } });
    const variants = await this.loadVariants(cart);
    await this.refreshPrices(cart, variants);
    const totals = await this.calculateTotals(cart);
    const lines = this.buildLines(cart, variants);
    return { cart, lines, totals };
  }

  private async loadVariants(cart: Cart): Promise<ProductVariant[]> {
    if (!cart.items?.length) return [];
    return this.variantRepo.find({
      where: { id: In(cart.items.map((i) => i.variantId)) },
      relations: { product: { images: true } },
    });
  }

  private buildLines(cart: Cart, variants: ProductVariant[]): CartLine[] {
    if (!cart.items?.length) return [];

    const byId = new Map(variants.map((v) => [v.id, v]));

    return cart.items.flatMap((item): CartLine[] => {
      const variant = byId.get(item.variantId);
      if (!variant) return [];
      const unitPrice = item.priceSnapshot;
      const primaryImage = [...(variant.product.images ?? [])].sort(
        (a, b) => a.order - b.order,
      )[0];
      return [
        {
          itemId: item.id,
          variantId: variant.id,
          productId: variant.product.id,
          productName: variant.product.name,
          productSlug: variant.product.slug,
          imageUrl: primaryImage?.url ?? null,
          size: variant.size,
          color: variant.color,
          quantity: item.quantity,
          unitPrice,
          lineTotal: (parseFloat(unitPrice) * item.quantity).toFixed(2),
          stock: variant.stock,
          stockIssue: item.quantity > variant.stock,
        },
      ];
    });
  }

  private async findVariant(variantId: string): Promise<ProductVariant> {
    const variant = await this.variantRepo.findOne({
      where: { id: variantId },
      relations: { product: true },
    });
    if (!variant)
      throw new NotFoundException('Variante de producto no encontrada');
    return variant;
  }

  /** Precio vigente en ARS: precio de la variante o base del producto, con la mejor promoción. */
  private async unitPrice(variant: ProductVariant): Promise<string> {
    const promotions = await this.pricing.activePromotions();
    return this.pricing.priceFor(variant, variant.product, promotions)
      .finalPriceArs;
  }

  /**
   * Alinea el precio de cada ítem con el vigente (cambió una promoción o el
   * precio base) para que carrito y checkout nunca muestren un precio viejo.
   */
  private async refreshPrices(
    cart: Cart,
    variants: ProductVariant[],
  ): Promise<void> {
    if (!cart.items?.length || variants.length === 0) return;
    const byId = new Map(variants.map((v) => [v.id, v]));
    const promotions = await this.pricing.activePromotions();

    for (const item of cart.items) {
      const variant = byId.get(item.variantId);
      if (!variant) continue;
      const current = this.pricing.priceFor(
        variant,
        variant.product,
        promotions,
      ).finalPriceArs;
      if (item.priceSnapshot !== current) {
        item.priceSnapshot = current;
        await this.itemRepo.save(item);
      }
    }
  }

  /** Subtotal en ARS (para validar el mínimo del cupón). */
  private calcSubtotal(cart: Cart): number {
    return this.subtotalCents(cart) / 100;
  }

  private subtotalCents(cart: Cart): number {
    return (cart.items ?? []).reduce(
      (acc, i) => acc + toCents(i.priceSnapshot) * i.quantity,
      0,
    );
  }

  /** Misma aritmética en centavos que el checkout: carrito y orden nunca difieren. */
  private async calculateTotals(cart: Cart): Promise<CartTotals> {
    const subtotalCents = this.subtotalCents(cart);

    let discountCents = 0;
    let appliedCode: string | null = null;

    if (cart.couponCode) {
      const coupon = await this.couponRepo.findOne({
        where: { code: cart.couponCode, isActive: true },
      });
      if (coupon) {
        appliedCode = coupon.code;
        const raw =
          coupon.discountType === DiscountType.FIXED
            ? toCents(coupon.discountValue)
            : Math.round((subtotalCents * Number(coupon.discountValue)) / 100);
        discountCents = Math.min(raw, subtotalCents);
      }
    }

    return {
      subtotal: fromCents(subtotalCents),
      discountAmount: fromCents(discountCents),
      couponCode: appliedCode,
      total: fromCents(subtotalCents - discountCents),
    };
  }
}
