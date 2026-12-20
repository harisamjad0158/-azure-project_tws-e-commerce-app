import { calculateTotal } from '@/lib/commerce/pricing';
import mongoose from 'mongoose';

export interface ICartItem {
  product: string;
  quantity: number;
  price: number;
}

export interface ICart {
  user: string;
  items: ICartItem[];
  total: number;
}

const cartItemSchema = new mongoose.Schema<ICartItem>({
  product: {
    type: String,
    ref: 'Product',
    required: true
  },
  quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 100,
      validate: {
        validator: Number.isSafeInteger,
        message: 'Quantity must be an integer'
      }
    },
  price: {
      type: Number,
      required: true,
      min: 0,
      max: 1000000,
      validate: {
        validator: Number.isFinite,
        message: 'Price must be finite'
      }
    }
}, { _id: false });

const cartSchema = new mongoose.Schema<ICart>({
  user: {
    type: String,
    required: true,
    unique: true
  },
  items: {
      type: [cartItemSchema],
      validate: {
        validator: (items: ICartItem[]) =>
          items.length <= 100 &&
          new Set(items.map(item => item.product)).size
            === items.length,
        message: 'Invalid or duplicate cart items'
      }
    },
  total: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: Number.isFinite
    }
}, {
  timestamps: true,
    optimisticConcurrency: true
});

// Calculate total before saving
cartSchema.pre('validate', function() {
  const validItems = this.items.every(item =>
    Number.isSafeInteger(item.quantity) &&
    item.quantity >= 1 &&
    item.quantity <= 100 &&
    Number.isFinite(item.price) &&
    item.price >= 0 &&
    item.price <= 1000000
  );

  if (validItems) {
    this.total = calculateTotal(this.items);
  }
});

const Cart: mongoose.Model<ICart> =
  (mongoose.models.Cart as mongoose.Model<ICart> | undefined) ??
  mongoose.model<ICart>('Cart', cartSchema);

export default Cart;
