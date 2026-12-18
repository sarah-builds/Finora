const {Schema}=require("mongoose");
const HoldingsSchema=new Schema({
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    symbol: String,
    costBasisPaise: { type: Number, min: 0 },
    name:String,
    qty:Number,
    avg:Number,
    price:Number,
    net:String,
    day:String,
});
HoldingsSchema.index({ userId: 1, symbol: 1 }, {
    unique: true, partialFilterExpression: { symbol: { $type: "string" } },
});

module.exports={HoldingsSchema};
