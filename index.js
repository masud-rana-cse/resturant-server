const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

const dbName = process.env.DB_NAME;
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const { getNextOrderId, generateId } = require("./utils/helper");
const uri = `mongodb://masud_user:masud_user17@ac-ahc4mf8-shard-00-00.99oknmk.mongodb.net:27017,ac-ahc4mf8-shard-00-01.99oknmk.mongodb.net:27017,ac-ahc4mf8-shard-00-02.99oknmk.mongodb.net:27017/?ssl=true&replicaSet=atlas-11k1xq-shard-0&authSource=admin&appName=Cluster0`;
// const uri = `mongodb+srv://masud_user:masud_user17@cluster0.99oknmk.mongodb.net/?appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    await client.connect();
    console.log("Connected to MongoDB");
    const CartCollection = client.db(dbName).collection("cartItem");
    const ProductCollection = client.db(dbName).collection("products");
    const UsersCollection = client.db(dbName).collection("users");
    const OrdersCollection = client.db(dbName).collection("orders");
    const ReservationsCollection = client.db(dbName).collection("reservations");
    const reviewsCollection = client.db(dbName).collection("reviews");
    //user related api

    app.post("/signUp", async (req, res) => {
      const { name, email, password } = req.body;
      console.log(req.body);
      if (!email || !password) {
        return res
          .status(400)
          .send({ success: false, message: "Email and password are required" });
      }

      const existingUser = await UsersCollection.findOne({ email });
      if (existingUser) {
        return res
          .status(409)
          .send({ success: false, message: "User already exists" });
      }

      const result = await UsersCollection.insertOne({
        name: name || "",
        email,
        password,
        role: "user",
        phone: "",
        address: "",
        createdAt: new Date(),
      });

      res.send({
        success: true,
        insertedId: result.insertedId,
        message: "Sign up successful",
      });
    });
    app.post("/signIn", async (req, res) => {
      const { email, password } = req.body;

      if (!email || !password) {
        return res
          .status(400)
          .send({ success: false, message: "Email and password are required" });
      }

      const user = await UsersCollection.findOne({ email });
      if (!user || user.password !== password) {
        return res
          .status(401)
          .send({ success: false, message: "Invalid email or password" });
      }

      res.send({
        success: true,
        message: "Login successful",
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user?.role,
          phone: user.phone || "",
          address: user.address || "",
        },
      });
    });

    app.get("/users", async (req, res) => {
      const { search = "", role = "" } = req.query;

      const query = {};
      if (search) {
        query.$or = [
          { name: { $regex: search, $options: "i" } },
          { email: { $regex: search, $options: "i" } },
        ];
      }
      if (role && role !== "All") {
        query.role = role;
      }

      const users = await UsersCollection.find(query)
        .sort({ createdAt: -1 })
        .toArray();

      // Never send password hashes/plaintext to the client, even in an admin view.
      const safeUsers = users.map(({ password, ...rest }) => rest);

      res.send({
        success: true,
        data: safeUsers,
        message: safeUsers.length > 0 ? "Fetch all users" : "No users found",
      });
    });
    app.get("/users/:id", async (req, res) => {
      const { id } = req.params;
      const getUser = await UsersCollection.findOne({ _id: new ObjectId(id) });
      if (!getUser) {
        res.status(400).send({
          success: false,
          message: "No user found",
        });
      }
      res.status(200).send({
        success: true,
        data: getUser,
        message: "Fetch user successfully",
      });
    });
    app.delete("/users/:id", async (req, res) => {
      const { id } = req.params;
      const result = await UsersCollection.deleteOne({ _id: new ObjectId(id) });

      if (result.deletedCount === 0) {
        return res.status(404).send({
          success: false,
          message: "User not found",
        });
      }

      res.send({
        success: true,
        message: "User removed successfully",
      });
    });
    // ── NEW: PATCH /users/:id/role — needed for the role-toggle / role-change UI ─
    // There was no way to actually persist a role change before this.
    app.patch("/users/:id/role", async (req, res) => {
      const { id } = req.params;
      const { role } = req.body;

      if (!role || !["user", "admin"].includes(role)) {
        return res.status(400).send({
          success: false,
          message: "role must be 'user' or 'admin'",
        });
      }

      const result = await UsersCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { role, updatedAt: new Date() } },
      );

      if (result.matchedCount === 0) {
        return res
          .status(404)
          .send({ success: false, message: "User not found" });
      }

      res.send({ success: true, message: "Role updated successfully" });
    });
    app.patch("/profile", async (req, res) => {
      const { email, name, phone, address } = req.body;

      if (!email) {
        return res
          .status(400)
          .send({ success: false, message: "Email is required" });
      }

      const result = await UsersCollection.updateOne(
        { email },
        {
          $set: {
            name: name || "",
            phone: phone || "",
            address: address || "",
            updatedAt: new Date(),
          },
        },
      );

      if (!result.matchedCount) {
        return res
          .status(404)
          .send({ success: false, message: "User not found" });
      }

      const updatedUser = await UsersCollection.findOne({ email });

      return res.send({
        success: true,
        message: "Profile updated successfully",
        user: {
          _id: updatedUser._id,
          name: updatedUser.name,
          email: updatedUser.email,
          phone: updatedUser.phone || "",
          address: updatedUser.address || "",
        },
      });
    });

    //product related api
    app.get("/products", async (req, res) => {
      const { search = "", category = "" } = req.query;

      const query = {};
      if (search) {
        query.name = { $regex: search, $options: "i" };
      }
      if (category && category !== "All") {
        query.category = category;
      }

      const products = await ProductCollection.find(query)
        .sort({ createdAt: -1 })
        .toArray();

      res.send({
        success: true,
        data: products,
        message: "Fetch all product",
      });
      // NOTE: removed the old `if (getCartItem.length > 0)` guard — an empty
      // result set is a perfectly valid response (e.g. "no products match this
      // search"), not an error. The old code would hang with no response sent
      // at all when the collection/filter returned zero docs.
    });
    app.get("/products/:id", async (req, res) => {
      const { id } = req.params;
      const getCartItem = await ProductCollection.findOne({
        _id: new ObjectId(id),
      });
      if (!getCartItem) {
        res.status(400).send({
          success: false,
          message: "No data founded",
        });
      }
      res.status(200).send({
        success: true,
        data: getCartItem,
        message: "Fetch all  product",
      });
    });
    // ── PATCHED: add-product now accepts category + stock ───────────────────────
    // Your ProductsPage form collects category and stock; the old schema
    // silently dropped both since the destructure didn't include them.
    app.post("/products/add-product", async (req, res) => {
      const { name, category, price, stock, image, description, rating } =
        req.body;

      if (!name || price === undefined || stock === undefined) {
        return res.status(400).send({
          success: false,
          message: "name, price, and stock are required",
        });
      }

      const result = await ProductCollection.insertOne({
        name,
        category: category || "Uncategorized",
        price: Number(price),
        stock: Number(stock),
        image: image || "",
        description: description || "",
        rating: rating || "",
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      res.send({
        success: true,
        data: { insertedId: result.insertedId },
        message: "Product added successfully",
      });
    });

    // ── NEW: PATCH /products/:id — needed for the "Edit Product" modal ──────────
    // ProductsPage has a full edit flow but there was no update endpoint at all.
    app.patch("/products/:id", async (req, res) => {
      const { id } = req.params;
      const { name, category, price, stock, image, description, rating } =
        req.body;

      const updateFields = { updatedAt: new Date() };
      if (name !== undefined) updateFields.name = name;
      if (category !== undefined) updateFields.category = category;
      if (price !== undefined) updateFields.price = Number(price);
      if (stock !== undefined) updateFields.stock = Number(stock);
      if (image !== undefined) updateFields.image = image;
      if (description !== undefined) updateFields.description = description;
      if (rating !== undefined) updateFields.rating = rating;

      const result = await ProductCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updateFields },
      );

      if (result.matchedCount === 0) {
        return res
          .status(404)
          .send({ success: false, message: "Product not found" });
      }

      res.send({ success: true, message: "Product updated successfully" });
    });

    app.delete("/products/:id", async (req, res) => {
      const { id } = req.params;
      const result = await ProductCollection.deleteOne({
        _id: new ObjectId(id),
      });

      if (result.deletedCount === 0) {
        return res.status(404).send({
          success: false,
          message: "Product not found",
        });
      }

      res.send({
        success: true,
        message: "Product removed successfully",
      });
    });

    app.post("/reservations", async (req, res) => {
      const { type = "reservation", customerName, phone, message, items = [] } = req.body;

      if (!customerName || !phone) {
        return res.status(400).send({
          success: false,
          message: "Name and phone number are required",
        });
      }

      const result = await ReservationsCollection.insertOne({
        type,
        customerName: customerName.trim(),
        phone: phone.trim(),
        message: message || "",
        items: Array.isArray(items) ? items : [],
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      res.send({
        success: true,
        data: { insertedId: result.insertedId },
        message:
          type === "message"
            ? "Message sent successfully"
            : "Reservation request submitted successfully",
      });
    });

    // cart related api
    app.get("/cartItem", async (req, res) => {
      const getCartItem = await CartCollection.find({}).toArray();
      if (getCartItem.length > 0) {
        res.send({
          success: true,
          data: getCartItem,
          message: "Fetch all cart item",
        });
      }
    });
    app.post("/cartItem/add-item", async (req, res) => {
      const { productId, name, price, image, description, rating } = req.body;

      console.log(req.body);
      if (!id) {
        return res.status(400).send({
          success: false,
          message: "No product added",
        });
      }

      const existingItem = await CartCollection.findOne({ productId });
      if (existingItem) {
        return res
          .status(409)
          .send({ success: false, message: "Item already exists" });
      }

      const result = await CartCollection.insertOne({
        productId,
        name,
        price,
        image,
        description,
        rating,
        createdAt: new Date(),
      });

      res.send({
        success: true,
        data: result,
        message: "Item add to cart successfully",
      });
    });
    app.delete("/cartItem/:id", async (req, res) => {
      const { id } = req.params;
      const result = await CartCollection.deleteOne({ _id: new ObjectId(id) });

      if (result.deletedCount === 0) {
        return res.status(404).send({
          success: false,
          message: "Item not found in cart",
        });
      }

      res.send({
        success: true,
        message: "Item removed from cart successfully",
      });
    });
    app.delete("/cartItem", async (req, res) => {
      const result = await CartCollection.deleteMany({});

      if (result.deletedCount === 0) {
        return res.status(404).send({
          success: false,
          message: "No items found in cart",
        });
      }

      res.send({
        success: true,
        message: "All items removed from cart successfully",
      });
    });

    //order related api

    app.get("/orders", async (req, res) => {
      const { search = "", status = "", page = 1, limit = 50 } = req.query;

      const query = {};

      if (status && status !== "All") {
        query.status = status;
      }

      if (search) {
        // Search across order id, customer name, customer email.
        // Adjust field paths if your order schema nests customer info differently.
        query.$or = [
          { "customer.name": { $regex: search, $options: "i" } },
          { "customer.email": { $regex: search, $options: "i" } },
          // Mongo _id isn't text-searchable directly; if you also store a
          // human-readable orderId string (e.g. "ORD-001"), search that too:
          { orderId: { $regex: search, $options: "i" } },
        ];
      }

      const skip = (Number(page) - 1) * Number(limit);

      const [orders, total] = await Promise.all([
        OrdersCollection.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(Number(limit))
          .toArray(),
        OrdersCollection.countDocuments(query),
      ]);

      res.status(200).send({
        success: true,
        data: orders,
        total,
        page: Number(page),
        limit: Number(limit),
        message: "Orders fetched successfully",
      });
    });
    // app.get("/orders/:id", async (req, res) => {
    //   const { id } = req.params;
    //   const getOrder = await OrdersCollection.findOne({
    //     _id: new ObjectId(id),
    //   });
    //   if (!getOrder) {
    //     res.status(400).send({
    //       success: false,
    //       message: "No order found",
    //     });
    //   }
    //   res.status(200).send({
    //     success: true,
    //     data: getOrder,
    //     message: "Fetch order successfully",
    //   });
    // });
    app.get("/orders/stats", async (req, res) => {
      const statuses = ["Pending", "Processing", "Delivered", "Cancelled"];

      const counts = await OrdersCollection.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]).toArray();

      const statusCounts = statuses.reduce((acc, s) => {
        acc[s] = counts.find((c) => c._id === s)?.count || 0;
        return acc;
      }, {});

      const revenueAgg = await OrdersCollection.aggregate([
        { $match: { status: { $ne: "Cancelled" } } },
        { $group: { _id: null, total: { $sum: "$total" } } },
      ]).toArray();

      res.status(200).send({
        success: true,
        data: {
          statusCounts,
          totalOrders: counts.reduce((s, c) => s + c.count, 0),
          totalRevenue: revenueAgg[0]?.total || 0,
        },
        message: "Order stats fetched successfully",
      });
    });
    app.post("/orders/place-order", async (req, res) => {
      const { items, userId, customer } = req.body;
      const resolvedUserId = userId || null;
      const getUser = await UsersCollection.findOne({
        _id: new ObjectId(resolvedUserId),
      });
      if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).send({
          success: false,
          message: "No items provided for the order",
        });
      }

      // Compute total server-side — never trust a client-sent total.
      const itemsTotal = items.reduce(
        (sum, item) => sum + item.price * (item.quantity || 1),
        0,
      );
      const deliveryFee = 50; // adjust or pull from config
      const total = itemsTotal + deliveryFee;

      const orderId = generateId();

      await CartCollection.deleteMany({});

      const orderDetails = {
        orderId, // e.g. "ORD-202606281"
        userId: resolvedUserId,
        customer: getUser || null, // { name, email, phone, address }
        items,
        total,
        createdAt: new Date(),
        updatedAt: new Date(),
        status: "Pending",
      };

      const orderResult = await OrdersCollection.insertOne(orderDetails);
      res.send({
        success: true,
        message: "Order placed successfully",
        insertedId: orderResult.insertedId,
        orderId,
        total,
      });
    });
    app.delete("/orders", async (req, res) => {
      const result = await OrdersCollection.deleteMany({});

      if (result.deletedCount === 0) {
        return res.status(404).send({
          success: false,
          message: "No orders found",
        });
      }

      res.send({
        success: true,
        message: "All orders removed successfully",
      });
    });
    app.delete("/orders/:id", async (req, res) => {
      const { id } = req.params;
      const result = await OrdersCollection.deleteOne({
        _id: new ObjectId(id),
      });

      if (result.deletedCount === 0) {
        return res.status(404).send({
          success: false,
          message: "Order not found",
        });
      }

      res.send({
        success: true,
        message: "Order removed successfully",
      });
    });
    app.patch("/orders/:id/status", async (req, res) => {
      const { id } = req.params;
      const { status } = req.body;

      if (!status) {
        return res.status(400).send({
          success: false,
          message: "Status is required",
        });
      }

      const result = await OrdersCollection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            status,
            updatedAt: new Date(),
          },
        },
      );

      if (result.matchedCount === 0) {
        return res.status(404).send({
          success: false,
          message: "Order not found",
        });
      }

      res.send({
        success: true,
        message: "Order status updated successfully",
      });
    });

    //reviews api
    app.get("/reviews", async (req, res) => {
      const getReviews = await reviewsCollection.find({}).toArray();
      if (getReviews.length > 0) {
        res.send({
          success: true,
          data: getReviews,
          message: "Fetch all reviews",
        });
      }
    });
    app.post("/reviews", async (req, res) => {
      const { name, email, rating, message } = req.body;

      if (!name || !email || !rating) {
        return res.status(400).send({
          success: false,
          message: "Name, email, and rating are required",
        });
      }

      const result = await reviewsCollection.insertOne({
        name,
        email,
        rating,
        message: message || "",
        createdAt: new Date(),
      });

      res.send({
        success: true,
        data: { insertedId: result.insertedId },
        message: "Review added successfully",
      });
    });

    app.get("/reviews/:productId", async (req, res) => {

      const productId = req.params.productId;

      const result = await reviewsCollection

        .find({ productId })

        .sort({ createdAt: -1 })

        .toArray();

      res.send(result);

    });
  } finally {
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("server is running");
});

const port = process.env.PORT || 5000;
app.listen(port, () => console.log("server is runnig"));
