import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  originalId: {
    type: String,
    required: true,
    unique: true
  },
  title: { 
    type: String, 
    required: true 
  },
  description: { 
    type: String, 
    required: true 
  },
  price: {
    type: Number,
    required: true,
    min: 0,
    max: 1000000,
    validate: Number.isFinite
  },
  oldPrice: {
    type: Number,
    min: 0,
    max: 1000000,
    validate: Number.isFinite
  },
  categories: [{ 
    type: String 
  }],
  image: [{ 
    type: String 
  }],
  rating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5,
    validate: Number.isFinite
  },
  sales: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isSafeInteger
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isSafeInteger
  },
  shop_category: { 
    type: String, 
    required: true 
  },
  unit_of_measure: { 
    type: String 
  },
  colors: [{ 
    type: String 
  }],
  sizes: [{ 
    type: String 
  }]
}, {
  timestamps: true
});

export default mongoose.models.Product || mongoose.model('Product', productSchema);
